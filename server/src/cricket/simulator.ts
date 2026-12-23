import { generateBallCommentary, generateInningsSummary } from '../ai/commentary.js';
import { config } from '../config.js';
import { generateRealisticBallOutcome } from '../cricket/engine.js';
import { BallRecord } from '../cricket/types.js';
import { MatchRepository } from '../db/repository.js';
import { PubSubBus } from '../realtime/pubsub.js';
import { PushService } from '../realtime/push.js';

export class MatchSimulator {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private stopped = false;
  private paused = false;
  private stepping = false;
  private resetPendingUntil = 0;
  private commentaryInFlight = new Set<string>();
  private lastLlmCommentaryAt = 0;

  constructor(
    private readonly repo: MatchRepository,
    private readonly pubsub: PubSubBus,
    private readonly push: PushService,
    private readonly matchId = 'demo',
    private readonly intervalMs = config.simIntervalMs,
    private readonly getConnectedClients: () => number = () => 1
  ) {}

  start(): void {
    if (this.timer) return;
    this.stopped = false;
    this.running = true;
    // Emit first ball promptly on boot so live clients don't wait idle if empty
    void this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  getStatus() {
    return {
      running: this.running,
      paused: this.paused,
      intervalMs: this.intervalMs,
      matchId: this.matchId,
    };
  }

  private async tick(): Promise<void> {
    if (this.paused || this.stepping) return;
    if (Date.now() < this.resetPendingUntil) return;
    await this.stepBall();
  }

  async stepBall(forcedOutcome?: string): Promise<BallRecord | null> {
    if (this.stepping) return null;
    this.stepping = true;
    try {
      const current = await this.repo.getMatchState(this.matchId);
      if (!current) return null;

      if (current.matchComplete) {
        const updated = await this.repo.advanceCycle(this.matchId);
        await this.pubsub.publish(this.matchId, {
          type: 'cycle_reset',
          matchId: this.matchId,
          cycle: updated.currentCycle,
        });
      }

      const outcome = generateRealisticBallOutcome(forcedOutcome);
      const result = await this.repo.appendBall(this.matchId, outcome);

      // 1. Fan out ball immediately (never blocked by AI commentary!)
      await this.pubsub.publish(this.matchId, {
        type: 'ball',
        matchId: this.matchId,
        seq: result.ball.seq,
        ball: result.ball,
      });

      // 2. Notify prediction scoring if an over completed
      if (result.completedOver) {
        await this.pubsub.publish(this.matchId, {
          type: 'prediction_scored',
          matchId: this.matchId,
          innings: result.completedOver.innings,
          over: result.completedOver.over,
          totalRuns: result.completedOver.totalRuns,
        });
      }

      // 3. Fire-and-forget async AI ball commentary (never blocks live feed)
      void this.attachCommentaryAsync(result.ball);

      // 4. Fire-and-forget wicket push notifications
      if (result.ball.isWicket) {
        const activeInn =
          result.ball.innings === 1 ? result.stateAfter.innings1 : result.stateAfter.innings2!;
        const scoreText = `${activeInn.battingTeam.code} ${activeInn.runs}/${activeInn.wickets} (${activeInn.overs} ov)`;
        void this.push.notifyWicket(this.matchId, result.ball, scoreText);
      }

      // 5. G2: Async AI innings summary when an innings ends
      if (result.completedInnings) {
        void this.generateAndPublishInningsSummary(
          result.ball.cycle,
          result.completedInnings,
          result.stateAfter
        );
        if (result.stateAfter.matchComplete) {
          // Brief 6s celebration before looping to next cycle
          this.resetPendingUntil = Date.now() + 6000;
        }
      }

      return result.ball;
    } catch (err) {
      console.error('[simulator] step error:', (err as Error).message);
      return null;
    } finally {
      this.stepping = false;
    }
  }

  async resetMatch(): Promise<number> {
    const updated = await this.repo.advanceCycle(this.matchId);
    this.resetPendingUntil = 0;
    await this.pubsub.publish(this.matchId, {
      type: 'cycle_reset',
      matchId: this.matchId,
      cycle: updated.currentCycle,
    });
    return updated.currentCycle;
  }

  private async attachCommentaryAsync(ball: BallRecord): Promise<void> {
    if (this.stopped || ball.commentary || this.commentaryInFlight.has(ball.id)) return;
    this.commentaryInFlight.add(ball.id);
    try {
      // Reserve LLM credits: only use Gemini commentary when fans are actively watching,
      // on major moments (6 or Wicket), and at most once every 30 seconds.
      const isHighlight = ball.isWicket || ball.batterRuns === 6;
      const hasActiveFans = this.getConnectedClients() > 0;
      const now = Date.now();
      const allowLlm = hasActiveFans && isHighlight && now - this.lastLlmCommentaryAt >= 30_000;
      if (allowLlm) {
        this.lastLlmCommentaryAt = now;
      }

      const { buildDeterministicCommentary } = await import('../ai/commentary.js');
      const commentary = allowLlm
        ? await generateBallCommentary(ball)
        : buildDeterministicCommentary(ball);
      if (this.stopped) return;
      const provider = allowLlm && process.env.GEMINI_API_KEY
        ? 'gemini'
        : process.env.GROQ_API_KEY
          ? 'groq'
          : process.env.OPENROUTER_API_KEY
            ? 'openrouter'
            : 'deterministic';
      await this.repo.updateBallCommentary(ball.id, commentary, {
        matchId: this.matchId,
        seq: ball.seq,
        provider,
      });
      if (this.stopped) return;
      await this.pubsub.publish(this.matchId, {
        type: 'commentary',
        matchId: this.matchId,
        seq: ball.seq,
        ballId: ball.id,
        commentary,
      });
    } catch (err) {
      if (!this.stopped) {
        console.warn('[ai-commentary] failed:', (err as Error).message);
      }
    } finally {
      this.commentaryInFlight.delete(ball.id);
    }
  }

  private async generateAndPublishInningsSummary(
    cycle: number,
    innings: 1 | 2,
    stateAfter: Awaited<ReturnType<MatchRepository['getMatchState']>>
  ): Promise<void> {
    if (!stateAfter) return;
    try {
      const scorecard = innings === 1 ? stateAfter.innings1 : stateAfter.innings2;
      if (!scorecard) return;
      const cycleBalls = await this.repo.getCycleBalls(this.matchId, cycle);
      const innBalls = cycleBalls.filter((b) => b.innings === innings);
      const summaryDraft = await generateInningsSummary(this.matchId, cycle, scorecard, innBalls);
      const saved = await this.repo.saveInningsSummary(summaryDraft);
      await this.pubsub.publish(this.matchId, {
        type: 'innings_summary',
        matchId: this.matchId,
        summary: saved,
      });
    } catch (err) {
      console.warn('[ai-summary] failed:', (err as Error).message);
    }
  }
}
