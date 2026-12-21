import crypto from 'node:crypto';
import { bucketForRuns, computeMatchState, getNextCreaseState, scorePrediction } from '../cricket/engine.js';
import {
  BallRecord,
  ChatMessage,
  ExtraType,
  InningsSummary,
  LeaderboardEntry,
  MatchRecord,
  MatchState,
  PredictionBucket,
  PredictionRecord,
  User,
  UserRole,
  UserWithPassword,
  WicketType,
} from '../cricket/types.js';
import { DbClient } from './index.js';
import { hashPassword } from './schema.js';

function rowToMatch(row: Record<string, unknown>): MatchRecord {
  return {
    id: String(row.id),
    title: String(row.title),
    venue: String(row.venue),
    format: String(row.format),
    oversPerInnings: Number(row.overs_per_innings),
    status: String(row.status) as MatchRecord['status'],
    currentCycle: Number(row.current_cycle),
    teamA: JSON.parse(String(row.team_a_json)),
    teamB: JSON.parse(String(row.team_b_json)),
    createdAt: String(row.created_at),
  };
}

function rowToBall(row: Record<string, unknown>): BallRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    cycle: Number(row.cycle),
    seq: Number(row.seq),
    innings: Number(row.innings) as 1 | 2,
    over: Number(row.over_num),
    ballInOver: Number(row.ball_in_over),
    legalBallCount: Number(row.legal_ball_count),
    batter: String(row.batter),
    nonStriker: String(row.non_striker),
    bowler: String(row.bowler),
    runs: Number(row.runs),
    batterRuns: Number(row.batter_runs),
    extraRuns: Number(row.extra_runs),
    extraType: String(row.extra_type) as ExtraType,
    isLegal: Number(row.is_legal) === 1,
    isWicket: Number(row.is_wicket) === 1,
    wicketType: String(row.wicket_type) as WicketType,
    dismissedPlayer: row.dismissed_player ? String(row.dismissed_player) : null,
    shot: String(row.shot),
    commentary: row.commentary ? String(row.commentary) : null,
    createdAt: String(row.created_at),
  };
}

export class MatchRepository {
  constructor(public readonly db: DbClient) {}

  async findUserByEmail(email: string): Promise<UserWithPassword | null> {
    const row = await this.db.get<Record<string, unknown>>(
      'SELECT * FROM users WHERE LOWER(email) = LOWER(?)',
      [email.trim()]
    );
    if (!row) return null;
    return {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name),
      passwordHash: String(row.password_hash),
      role: String(row.role) as UserRole,
      createdAt: String(row.created_at),
    };
  }

  async createUser(email: string, password: string, name: string): Promise<User> {
    const id = `user-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    // Server always enforces 'fan' role on public signup
    const role: UserRole = 'fan';
    await this.db.run(
      'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, email.trim().toLowerCase(), name.trim(), hashPassword(password), role, now]
    );
    return { id, email: email.trim().toLowerCase(), name: name.trim(), role, createdAt: now };
  }

  async getAllMatches(): Promise<MatchRecord[]> {
    const rows = await this.db.query<Record<string, unknown>>(
      'SELECT * FROM matches ORDER BY CASE WHEN id = ? THEN 0 ELSE 1 END, created_at ASC',
      ['demo']
    );
    return rows.map(rowToMatch);
  }

  async getMatch(matchId: string): Promise<MatchRecord | null> {
    const row = await this.db.get<Record<string, unknown>>('SELECT * FROM matches WHERE id = ?', [matchId]);
    return row ? rowToMatch(row) : null;
  }

  async getCycleBalls(matchId: string, cycle: number): Promise<BallRecord[]> {
    const rows = await this.db.query<Record<string, unknown>>(
      'SELECT * FROM balls WHERE match_id = ? AND cycle = ? ORDER BY seq ASC',
      [matchId, cycle]
    );
    return rows.map(rowToBall);
  }

  async getBallsSince(matchId: string, sinceSeq: number): Promise<BallRecord[]> {
    const rows = await this.db.query<Record<string, unknown>>(
      'SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC',
      [matchId, sinceSeq]
    );
    return rows.map(rowToBall);
  }

  async getMatchState(matchId: string): Promise<MatchState | null> {
    const match = await this.getMatch(matchId);
    if (!match) return null;
    const balls = await this.getCycleBalls(matchId, match.currentCycle);
    return computeMatchState(match, balls);
  }

  async advanceCycle(matchId: string): Promise<MatchRecord> {
    await this.db.run('UPDATE matches SET current_cycle = current_cycle + 1, status = ? WHERE id = ?', [
      'live',
      matchId,
    ]);
    const updated = await this.getMatch(matchId);
    if (!updated) throw new Error(`Match ${matchId} not found`);
    return updated;
  }

  async appendBall(
    matchId: string,
    outcome: {
      runs: number;
      batterRuns: number;
      extraRuns: number;
      extraType: ExtraType;
      isLegal: boolean;
      isWicket: boolean;
      wicketType: WicketType;
      shot: string;
    }
  ): Promise<{
    ball: BallRecord;
    stateBefore: MatchState;
    stateAfter: MatchState;
    completedOver: { innings: 1 | 2; over: number; totalRuns: number } | null;
    completedInnings: 1 | 2 | null;
  }> {
    return this.db.transaction(async (tx) => {
      const matchRow = await tx.get<Record<string, unknown>>('SELECT * FROM matches WHERE id = ?', [matchId]);
      if (!matchRow) throw new Error(`Match ${matchId} not found`);
      const match = rowToMatch(matchRow);

      const cycleBallRows = await tx.query<Record<string, unknown>>(
        'SELECT * FROM balls WHERE match_id = ? AND cycle = ? ORDER BY seq ASC',
        [matchId, match.currentCycle]
      );
      const cycleBalls = cycleBallRows.map(rowToBall);
      const stateBefore = computeMatchState(match, cycleBalls);

      if (stateBefore.matchComplete) {
        throw new Error('Match cycle is already complete');
      }

      const maxSeqRow = await tx.get<{ max_seq: number | null }>(
        'SELECT MAX(seq) AS max_seq FROM balls WHERE match_id = ?',
        [matchId]
      );
      const nextSeq = Number(maxSeqRow?.max_seq ?? 0) + 1;

      const innings = stateBefore.currentInnings;
      const battingTeam = innings === 1 ? match.teamA : match.teamB;
      const bowlingTeam = innings === 1 ? match.teamB : match.teamA;
      const innBalls = cycleBalls.filter((b) => b.innings === innings);
      const crease = getNextCreaseState(battingTeam, bowlingTeam, innBalls);

      const newLegalBallCount = crease.legalBalls + (outcome.isLegal ? 1 : 0);
      const dismissedPlayer = outcome.isWicket ? crease.striker : null;
      const ballId = `ball-${matchId}-${nextSeq}`;
      const now = new Date().toISOString();

      await tx.run(
        `INSERT INTO balls (
          id, match_id, cycle, seq, innings, over_num, ball_in_over, legal_ball_count,
          batter, non_striker, bowler, runs, batter_runs, extra_runs, extra_type,
          is_legal, is_wicket, wicket_type, dismissed_player, shot, commentary, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ballId,
          matchId,
          match.currentCycle,
          nextSeq,
          innings,
          crease.over,
          crease.ballInOver,
          newLegalBallCount,
          crease.striker,
          crease.nonStriker,
          crease.bowler,
          outcome.runs,
          outcome.batterRuns,
          outcome.extraRuns,
          outcome.extraType,
          outcome.isLegal ? 1 : 0,
          outcome.isWicket ? 1 : 0,
          outcome.wicketType,
          dismissedPlayer,
          outcome.shot,
          null,
          now,
        ]
      );

      const ball: BallRecord = {
        id: ballId,
        matchId,
        cycle: match.currentCycle,
        seq: nextSeq,
        innings,
        over: crease.over,
        ballInOver: crease.ballInOver,
        legalBallCount: newLegalBallCount,
        batter: crease.striker,
        nonStriker: crease.nonStriker,
        bowler: crease.bowler,
        runs: outcome.runs,
        batterRuns: outcome.batterRuns,
        extraRuns: outcome.extraRuns,
        extraType: outcome.extraType,
        isLegal: outcome.isLegal,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
        dismissedPlayer,
        shot: outcome.shot,
        commentary: null,
        createdAt: now,
      };

      const allAfter = [...cycleBalls, ball];
      const stateAfter = computeMatchState(match, allAfter);

      const innAfter = innings === 1 ? stateAfter.innings1 : stateAfter.innings2!;
      const overLegalCompleted = outcome.isLegal && newLegalBallCount % 6 === 0;
      const inningsJustCompleted = innAfter.completed;

      // Sync normalized innings snapshot
      await tx.run(
        `INSERT INTO innings (
          id, match_id, cycle, innings_num, batting_team_code, bowling_team_code,
          runs, wickets, legal_balls, completed, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(match_id, cycle, innings_num) DO UPDATE SET
          runs = excluded.runs,
          wickets = excluded.wickets,
          legal_balls = excluded.legal_balls,
          completed = excluded.completed,
          updated_at = excluded.updated_at`,
        [
          `inn-${matchId}-${match.currentCycle}-${innings}`,
          matchId,
          match.currentCycle,
          innings,
          innAfter.battingTeam.code,
          innAfter.bowlingTeam.code,
          innAfter.runs,
          innAfter.wickets,
          innAfter.legalBalls,
          innAfter.completed ? 1 : 0,
          now,
        ]
      );

      let completedOver: { innings: 1 | 2; over: number; totalRuns: number } | null = null;
      if (overLegalCompleted || inningsJustCompleted) {
        const overRuns = allAfter
          .filter((b) => b.innings === innings && b.over === crease.over)
          .reduce((sum, b) => sum + b.runs, 0);
        completedOver = { innings, over: crease.over, totalRuns: overRuns };

        // Score pending predictions for this over immediately in the same transaction
        const pending = await tx.query<Record<string, unknown>>(
          `SELECT * FROM predictions
           WHERE match_id = ? AND cycle = ? AND innings = ? AND over_num = ? AND status = 'pending'`,
          [matchId, match.currentCycle, innings, crease.over]
        );
        for (const p of pending) {
          const { actualBucket, points } = scorePrediction(
            String(p.bucket) as PredictionBucket,
            overRuns
          );
          await tx.run(
            `UPDATE predictions
             SET status = 'scored', actual_runs = ?, actual_bucket = ?, points_awarded = ?
             WHERE id = ?`,
            [overRuns, actualBucket, points, String(p.id)]
          );

          await tx.run(
            `INSERT INTO leaderboard_scores (
              match_id, user_id, user_name, points, exact_hits, close_hits, predictions_count, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
            ON CONFLICT(match_id, user_id) DO UPDATE SET
              user_name = excluded.user_name,
              points = leaderboard_scores.points + excluded.points,
              exact_hits = leaderboard_scores.exact_hits + excluded.exact_hits,
              close_hits = leaderboard_scores.close_hits + excluded.close_hits,
              predictions_count = leaderboard_scores.predictions_count + 1,
              updated_at = excluded.updated_at`,
            [
              matchId,
              String(p.user_id),
              String(p.user_name),
              points,
              points === 10 ? 1 : 0,
              points === 3 ? 1 : 0,
              now,
            ]
          );
        }
      }

      return {
        ball,
        stateBefore,
        stateAfter,
        completedOver,
        completedInnings: inningsJustCompleted ? innings : null,
      };
    });
  }

  async updateBallCommentary(
    ballId: string,
    commentary: string,
    meta?: { matchId: string; seq: number; provider: string }
  ): Promise<void> {
    await this.db.run('UPDATE balls SET commentary = ? WHERE id = ?', [commentary, ballId]);
    if (meta) {
      await this.db.run(
        `INSERT INTO ai_commentary (ball_id, match_id, seq, provider, text, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(ball_id) DO NOTHING`,
        [ballId, meta.matchId, meta.seq, meta.provider, commentary, new Date().toISOString()]
      );
    }
  }

  async createPrediction(params: {
    matchId: string;
    userId: string;
    userName: string;
    innings: 1 | 2;
    over: number;
    bucket: PredictionBucket;
  }): Promise<{ ok: true; prediction: PredictionRecord } | { ok: false; status: number; error: string }> {
    const state = await this.getMatchState(params.matchId);
    if (!state) return { ok: false, status: 404, error: 'Match not found' };
    if (state.matchComplete) {
      return { ok: false, status: 409, error: 'Match is already complete' };
    }
    if (params.over < 1 || params.over > state.match.oversPerInnings) {
      return {
        ok: false,
        status: 400,
        error: `Over must be between 1 and ${state.match.oversPerInnings}`,
      };
    }

    // Check if over has already started or belongs to a past innings
    if (params.innings < state.currentInnings) {
      return { ok: false, status: 409, error: 'Innings already completed; predictions locked' };
    }
    if (params.innings === state.currentInnings) {
      const balls = await this.getCycleBalls(params.matchId, state.cycle);
      const started = balls.some((b) => b.innings === params.innings && b.over === params.over);
      if (started) {
        return {
          ok: false,
          status: 409,
          error: `Predictions for Innings ${params.innings} Over ${params.over} are locked (over already started)`,
        };
      }
    }

    // Check duplicate prediction per fan per over
    const existing = await this.db.get<Record<string, unknown>>(
      `SELECT id FROM predictions
       WHERE match_id = ? AND cycle = ? AND user_id = ? AND innings = ? AND over_num = ?`,
      [params.matchId, state.cycle, params.userId, params.innings, params.over]
    );
    if (existing) {
      return {
        ok: false,
        status: 409,
        error: `You already submitted a prediction for Innings ${params.innings} Over ${params.over}`,
      };
    }

    const id = `pred-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await this.db.run(
      `INSERT INTO predictions (
        id, match_id, cycle, user_id, user_name, innings, over_num, bucket, status, points_awarded, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)`,
      [id, params.matchId, state.cycle, params.userId, params.userName, params.innings, params.over, params.bucket, now]
    );

    return {
      ok: true,
      prediction: {
        id,
        matchId: params.matchId,
        cycle: state.cycle,
        userId: params.userId,
        userName: params.userName,
        innings: params.innings,
        over: params.over,
        bucket: params.bucket,
        status: 'pending',
        actualRuns: null,
        actualBucket: null,
        pointsAwarded: 0,
        createdAt: now,
      },
    };
  }

  async getUserPredictions(matchId: string, userId: string): Promise<PredictionRecord[]> {
    const match = await this.getMatch(matchId);
    if (!match) return [];
    const rows = await this.db.query<Record<string, unknown>>(
      `SELECT * FROM predictions WHERE match_id = ? AND cycle = ? AND user_id = ?
       ORDER BY innings ASC, over_num ASC`,
      [matchId, match.currentCycle, userId]
    );
    return rows.map((r) => ({
      id: String(r.id),
      matchId: String(r.match_id),
      cycle: Number(r.cycle),
      userId: String(r.user_id),
      userName: String(r.user_name),
      innings: Number(r.innings) as 1 | 2,
      over: Number(r.over_num),
      bucket: String(r.bucket) as PredictionBucket,
      status: String(r.status) as 'pending' | 'scored',
      actualRuns: r.actual_runs !== null && r.actual_runs !== undefined ? Number(r.actual_runs) : null,
      actualBucket: r.actual_bucket ? (String(r.actual_bucket) as PredictionBucket) : null,
      pointsAwarded: Number(r.points_awarded),
      createdAt: String(r.created_at),
    }));
  }

  async getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const materialized = await this.db.query<Record<string, unknown>>(
      `SELECT user_id, user_name, points, exact_hits, close_hits, predictions_count
       FROM leaderboard_scores
       WHERE match_id = ?
       ORDER BY points DESC, exact_hits DESC, user_name ASC
       LIMIT 50`,
      [matchId]
    );
    if (materialized.length > 0) {
      return materialized.map((r, idx) => ({
        rank: idx + 1,
        userId: String(r.user_id),
        userName: String(r.user_name),
        points: Number(r.points ?? 0),
        exactHits: Number(r.exact_hits ?? 0),
        closeHits: Number(r.close_hits ?? 0),
        predictionsCount: Number(r.predictions_count ?? 0),
      }));
    }

    const rows = await this.db.query<Record<string, unknown>>(
      `SELECT
         user_id,
         MAX(user_name) AS user_name,
         SUM(points_awarded) AS total_points,
         SUM(CASE WHEN points_awarded = 10 THEN 1 ELSE 0 END) AS exact_hits,
         SUM(CASE WHEN points_awarded = 3 THEN 1 ELSE 0 END) AS close_hits,
         COUNT(*) AS predictions_count
       FROM predictions
       WHERE match_id = ?
       GROUP BY user_id
       ORDER BY total_points DESC, exact_hits DESC, user_name ASC
       LIMIT 50`,
      [matchId]
    );
    return rows.map((r, idx) => ({
      rank: idx + 1,
      userId: String(r.user_id),
      userName: String(r.user_name),
      points: Number(r.total_points ?? 0),
      exactHits: Number(r.exact_hits ?? 0),
      closeHits: Number(r.close_hits ?? 0),
      predictionsCount: Number(r.predictions_count ?? 0),
    }));
  }

  async getAdminOverview(matchId: string) {
    const totalBallsRow = await this.db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM balls WHERE match_id = ?', [
      matchId,
    ]);
    const predRow = await this.db.get<{ total: number; pending: number; scored: number }>(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status = 'scored' THEN 1 ELSE 0 END) AS scored
       FROM predictions WHERE match_id = ?`,
      [matchId]
    );
    const chatRow = await this.db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM chat_messages WHERE match_id = ?',
      [matchId]
    );
    const usersRow = await this.db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
    return {
      totalBalls: Number(totalBallsRow?.cnt ?? 0),
      totalUsers: Number(usersRow?.cnt ?? 0),
      predictions: {
        total: Number(predRow?.total ?? 0),
        pending: Number(predRow?.pending ?? 0),
        scored: Number(predRow?.scored ?? 0),
      },
      chatMessages: Number(chatRow?.cnt ?? 0),
    };
  }

  async saveChatMessage(msg: Omit<ChatMessage, 'id' | 'createdAt'>): Promise<ChatMessage> {
    const id = `chat-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    await this.db.run(
      'INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, msg.matchId, msg.userId, msg.userName, msg.userRole, msg.text, createdAt]
    );
    return { id, ...msg, createdAt };
  }

  async getRecentChat(matchId: string, limit = 50): Promise<ChatMessage[]> {
    const rows = await this.db.query<Record<string, unknown>>(
      'SELECT * FROM chat_messages WHERE match_id = ? ORDER BY created_at DESC LIMIT ?',
      [matchId, limit]
    );
    return rows
      .reverse()
      .map((r) => ({
        id: String(r.id),
        matchId: String(r.match_id),
        userId: String(r.user_id),
        userName: String(r.user_name),
        userRole: String(r.user_role) as UserRole,
        text: String(r.text),
        createdAt: String(r.created_at),
      }));
  }

  async saveInningsSummary(summary: Omit<InningsSummary, 'id' | 'createdAt'>): Promise<InningsSummary> {
    const id = `sum-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    await this.db.run(
      `INSERT INTO innings_summaries (
        id, match_id, cycle, innings, batting_team, runs, wickets, overs, summary_text, highlights_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(match_id, cycle, innings) DO UPDATE SET
        summary_text = excluded.summary_text,
        highlights_json = excluded.highlights_json`,
      [
        id,
        summary.matchId,
        summary.cycle,
        summary.innings,
        summary.battingTeam,
        summary.runs,
        summary.wickets,
        summary.overs,
        summary.summaryText,
        JSON.stringify(summary.highlights),
        createdAt,
      ]
    );
    return { id, ...summary, createdAt };
  }

  async getInningsSummaries(matchId: string, cycle: number): Promise<InningsSummary[]> {
    const rows = await this.db.query<Record<string, unknown>>(
      'SELECT * FROM innings_summaries WHERE match_id = ? AND cycle = ? ORDER BY innings ASC',
      [matchId, cycle]
    );
    return rows.map((r) => ({
      id: String(r.id),
      matchId: String(r.match_id),
      cycle: Number(r.cycle),
      innings: Number(r.innings) as 1 | 2,
      battingTeam: String(r.batting_team),
      runs: Number(r.runs),
      wickets: Number(r.wickets),
      overs: String(r.overs),
      summaryText: String(r.summary_text),
      highlights: JSON.parse(String(r.highlights_json)),
      createdAt: String(r.created_at),
    }));
  }

  async savePushSubscription(sub: {
    endpoint: string;
    keys: unknown;
    userId: string | null;
    matchId: string;
  }): Promise<void> {
    const id = `push-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await this.db.run(
      `INSERT INTO push_subscriptions (id, endpoint, keys_json, user_id, match_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET keys_json = excluded.keys_json, match_id = excluded.match_id`,
      [id, sub.endpoint, JSON.stringify(sub.keys), sub.userId, sub.matchId, now]
    );
  }

  async getPushSubscriptions(matchId: string): Promise<Array<{ endpoint: string; keys: Record<string, string> }>> {
    const rows = await this.db.query<Record<string, unknown>>(
      'SELECT endpoint, keys_json FROM push_subscriptions WHERE match_id = ?',
      [matchId]
    );
    return rows.map((r) => ({
      endpoint: String(r.endpoint),
      keys: JSON.parse(String(r.keys_json)),
    }));
  }

  async deletePushSubscription(endpoint: string): Promise<void> {
    await this.db.run('DELETE FROM push_subscriptions WHERE endpoint = ?', [endpoint]);
  }
}

export { bucketForRuns };
