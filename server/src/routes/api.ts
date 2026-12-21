import express, { Router } from 'express';
import { z } from 'zod';
import { answerMatchQuestion } from '../ai/ask.js';
import { getActiveLlmProvider } from '../ai/llm.js';
import { moderateChatMessage } from '../ai/moderation.js';
import { AuthedRequest, optionalAuth, requireAdmin, requireAuth, signToken } from '../auth/jwt.js';
import { MatchSimulator } from '../cricket/simulator.js';
import { PredictionBucket } from '../cricket/types.js';
import { MatchRepository } from '../db/repository.js';
import { verifyPassword } from '../db/schema.js';
import { PubSubBus } from '../realtime/pubsub.js';
import { PushService } from '../realtime/push.js';
import { WsHub } from '../realtime/wsHub.js';

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
  name: z.string().min(1).max(80),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]).optional().default(1),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const chatSchema = z.object({
  text: z.string().min(1).max(500),
});

const askSchema = z.object({
  question: z.string().min(1).max(500),
});

const simulateSchema = z
  .object({
    action: z.enum(['step', 'pause', 'resume', 'reset']).optional().default('step'),
    outcome: z.enum(['0', '1', '2', '3', '4', '6', 'W', 'WD', 'NB']).optional(),
  })
  .optional()
  .default({ action: 'step' });

export function createApiRouter(deps: {
  repo: MatchRepository;
  pubsub: PubSubBus;
  simulator: MatchSimulator;
  push: PushService;
  getWsHub?: () => WsHub | null;
}): Router {
  const router = express.Router();
  const { repo, pubsub, simulator, push, getWsHub } = deps;

  // Sliding window rate limiter for chat: 5 messages per 10 seconds per user
  const chatTimestamps = new Map<string, number[]>();
  const lastChatByUser = new Map<string, { text: string; at: number }>();
  const moderationStats = {
    allowed: 0,
    blocked: 0,
    spamBlocked: 0,
    recentBlocked: [] as Array<{ userName: string; reason: string; at: string }>,
  };
  const RATE_LIMIT_MAX = 5;
  const RATE_LIMIT_WINDOW_MS = 10_000;

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      pubsub: pubsub.mode,
      aiProvider: getActiveLlmProvider(),
      wsClients: getWsHub?.()?.getConnectedCount() ?? 0,
      simulator: simulator.getStatus(),
    });
  });

  // --- Auth ---
  router.post('/auth/signup', async (req, res) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid signup payload', details: parsed.error.flatten() });
      return;
    }
    const { email, password, name } = parsed.data;
    const existing = await repo.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }
    const user = await repo.createUser(email, password, name);
    const token = signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    res.status(201).json({ token, user });
  });

  router.post('/auth/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid login payload' });
      return;
    }
    const { email, password } = parsed.data;
    const userWithHash = await repo.findUserByEmail(email);
    if (!userWithHash || !verifyPassword(password, userWithHash.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    const user = {
      id: userWithHash.id,
      email: userWithHash.email,
      name: userWithHash.name,
      role: userWithHash.role,
      createdAt: userWithHash.createdAt,
    };
    const token = signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    res.json({ token, user });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  // --- Matches & Live Feed ---
  router.get('/matches', async (_req, res) => {
    const matches = await repo.getAllMatches();
    const enriched = await Promise.all(
      matches.map(async (m) => {
        const state = await repo.getMatchState(m.id);
        return {
          ...m,
          statusText: state?.statusText ?? 'Live',
          lastSeq: state?.lastSeq ?? 0,
          innings1Score: state ? `${state.innings1.runs}/${state.innings1.wickets} (${state.innings1.overs})` : '0/0 (0.0)',
          innings2Score: state?.innings2
            ? `${state.innings2.runs}/${state.innings2.wickets} (${state.innings2.overs})`
            : null,
        };
      })
    );
    res.json({ matches: enriched });
  });

  router.get('/matches/:id', async (req, res) => {
    const matchId = String(req.params.id);
    const state = await repo.getMatchState(matchId);
    if (!state) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const summaries = await repo.getInningsSummaries(matchId, state.cycle);
    res.json({ ...state, summaries });
  });

  router.get('/matches/:id/balls', async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const sinceRaw = req.query.since;
    const since = sinceRaw !== undefined ? Math.max(0, Number.parseInt(String(sinceRaw), 10) || 0) : 0;
    const balls = await repo.getBallsSince(matchId, since);
    res.json({ balls });
  });

  // --- Predictions & Leaderboard ---
  router.post('/matches/:id/predictions', requireAuth, async (req: AuthedRequest, res) => {
    const matchId = String(req.params.id);
    const rawBody = {
      ...req.body,
      innings: req.body?.innings !== undefined ? Number(req.body.innings) : 1,
      over: req.body?.over !== undefined ? Number(req.body.over) : undefined,
    };
    const parsed = predictionSchema.safeParse(rawBody);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid prediction. Bucket must be "0-5", "6-10", or "11+".',
        details: parsed.error.flatten(),
      });
      return;
    }

    const result = await repo.createPrediction({
      matchId,
      userId: req.user!.userId,
      userName: req.user!.name,
      innings: parsed.data.innings,
      over: parsed.data.over,
      bucket: parsed.data.bucket as PredictionBucket,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ prediction: result.prediction });
  });

  router.get('/matches/:id/predictions/me', requireAuth, async (req: AuthedRequest, res) => {
    const predictions = await repo.getUserPredictions(String(req.params.id), req.user!.userId);
    res.json({ predictions });
  });

  router.get('/matches/:id/leaderboard', async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const leaderboard = await repo.getLeaderboard(matchId);
    res.json({ leaderboard });
  });

  // --- Fan Chat (Rate Limit + AI Moderation) ---
  router.get('/matches/:id/chat', async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const messages = await repo.getRecentChat(matchId, 60);
    res.json({ messages });
  });

  router.post('/matches/:id/chat', requireAuth, async (req: AuthedRequest, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }

    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message text is required (max 500 chars)' });
      return;
    }

    const userId = req.user!.userId;
    const now = Date.now();
    const recent = (chatTimestamps.get(userId) ?? []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (recent.length >= RATE_LIMIT_MAX) {
      const retryAfterSec = Math.ceil((RATE_LIMIT_WINDOW_MS - (now - recent[0])) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      res.status(429).json({
        error: `Rate limit exceeded: max ${RATE_LIMIT_MAX} messages per 10 seconds`,
        retryAfterSec,
      });
      return;
    }

    // Record attempt in sliding window before moderation so spammers can't flood moderation
    recent.push(now);
    chatTimestamps.set(userId, recent);

    // Duplicate/spam check within 15 seconds
    const normalizedText = parsed.data.text.trim().toLowerCase().replace(/\s+/g, ' ');
    const prevMsg = lastChatByUser.get(userId);
    if (prevMsg && prevMsg.text === normalizedText && now - prevMsg.at < 15_000) {
      moderationStats.blocked += 1;
      moderationStats.spamBlocked += 1;
      moderationStats.recentBlocked = [
        { userName: req.user!.name, reason: 'Duplicate spam message', at: new Date().toISOString() },
        ...moderationStats.recentBlocked,
      ].slice(0, 10);
      res.status(422).json({
        error: 'Duplicate spam message blocked. Please avoid repeating the exact same message.',
        moderated: true,
      });
      return;
    }

    const moderation = await moderateChatMessage(parsed.data.text);
    if (!moderation.allowed) {
      moderationStats.blocked += 1;
      moderationStats.recentBlocked = [
        {
          userName: req.user!.name,
          reason: moderation.reason || 'Abusive content',
          at: new Date().toISOString(),
        },
        ...moderationStats.recentBlocked,
      ].slice(0, 10);
      res.status(422).json({
        error: moderation.reason || 'Message blocked by AI moderation',
        moderated: true,
      });
      return;
    }

    moderationStats.allowed += 1;
    lastChatByUser.set(userId, { text: normalizedText, at: now });

    const saved = await repo.saveChatMessage({
      matchId,
      userId,
      userName: req.user!.name,
      userRole: req.user!.role,
      text: parsed.data.text.trim(),
    });

    await pubsub.publish(matchId, {
      type: 'chat',
      matchId,
      message: saved,
    });

    res.status(201).json({ message: saved });
  });

  // --- Ask the Match (Grounded AI) ---
  router.post('/matches/:id/ask', optionalAuth, async (req, res) => {
    const matchId = String(req.params.id);
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Question is required' });
      return;
    }
    const state = await repo.getMatchState(matchId);
    if (!state) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const cycleBalls = await repo.getCycleBalls(matchId, state.cycle);
    const result = await answerMatchQuestion(parsed.data.question, state, cycleBalls);
    res.json(result);
  });

  // --- Admin Simulator Control ---
  router.post('/matches/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const parsed = simulateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid simulate payload' });
      return;
    }

    const { action, outcome } = parsed.data;
    if (action === 'pause') {
      simulator.setPaused(true);
      res.json({ status: 'paused', simulator: simulator.getStatus() });
      return;
    }
    if (action === 'resume') {
      simulator.setPaused(false);
      res.json({ status: 'resumed', simulator: simulator.getStatus() });
      return;
    }
    if (action === 'reset') {
      const cycle = await simulator.resetMatch();
      res.json({ status: 'reset', cycle });
      return;
    }

    const ball = await simulator.stepBall(outcome);
    res.status(201).json({ status: 'stepped', ball });
  });

  // --- Admin Dashboard Overview (Protected) ---
  router.get('/admin/stats', requireAuth, requireAdmin, async (_req, res) => {
    const matchId = 'demo';
    const [state, overview, leaderboard] = await Promise.all([
      repo.getMatchState(matchId),
      repo.getAdminOverview(matchId),
      repo.getLeaderboard(matchId),
    ]);

    res.json({
      health: {
        status: 'ok',
        dbDialect: repo.db.dialect,
        pubsubMode: pubsub.mode,
        aiProvider: getActiveLlmProvider(),
        connectedWsClients: getWsHub?.()?.getConnectedCount() ?? 0,
        matchWsClients: getWsHub?.()?.getConnectedCount(matchId) ?? 0,
      },
      simulator: simulator.getStatus(),
      match: state
        ? {
            id: state.match.id,
            title: state.match.title,
            cycle: state.cycle,
            statusText: state.statusText,
            lastSeq: state.lastSeq,
            currentInnings: state.currentInnings,
            currentOver: state.currentOver,
          }
        : null,
      overview,
      moderation: moderationStats,
      topPredictors: leaderboard.slice(0, 5),
      recentBalls: state?.recentBalls.slice(0, 6) ?? [],
    });
  });

  // --- Web Push Subscriptions (Bonus) ---
  router.get('/push/vapid-key', (_req, res) => {
    res.json({ publicKey: push.publicKey });
  });

  router.post('/push/subscribe', optionalAuth, async (req: AuthedRequest, res) => {
    const body = req.body as { subscription?: { endpoint?: string; keys?: unknown }; matchId?: string };
    if (!body?.subscription?.endpoint || !body.subscription.keys) {
      res.status(400).json({ error: 'Invalid push subscription' });
      return;
    }
    await repo.savePushSubscription({
      endpoint: body.subscription.endpoint,
      keys: body.subscription.keys,
      userId: req.user?.userId ?? null,
      matchId: body.matchId || 'demo',
    });
    res.status(201).json({ subscribed: true });
  });

  return router;
}
