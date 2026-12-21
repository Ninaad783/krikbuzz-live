import {
  AdminStats,
  BallRecord,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  MatchRecord,
  MatchState,
  PredictionBucket,
  PredictionRecord,
  User,
} from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHealth() {
    return request<{ status: string; aiProvider: string; pubsub: string }>('/api/health');
  },
  signup(email: string, password: string, name: string) {
    return request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
  },
  login(email: string, password: string) {
    return request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  getMatches() {
    return request<{
      matches: Array<
        MatchRecord & {
          statusText: string;
          lastSeq: number;
          innings1Score: string;
          innings2Score: string | null;
        }
      >;
    }>('/api/matches');
  },
  getMatchState(matchId: string) {
    return request<MatchState>(`/api/matches/${encodeURIComponent(matchId)}`);
  },
  getBallsSince(matchId: string, since: number) {
    return request<{ balls: BallRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`
    );
  },
  createPrediction(
    matchId: string,
    payload: { innings: 1 | 2; over: number; bucket: PredictionBucket },
    token: string
  ) {
    return request<{ prediction: PredictionRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },
  getMyPredictions(matchId: string, token: string) {
    return request<{ predictions: PredictionRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
      {},
      token
    );
  },
  getLeaderboard(matchId: string) {
    return request<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
    );
  },
  getChat(matchId: string) {
    return request<{ messages: ChatMessage[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`
    );
  },
  sendChat(matchId: string, text: string, token: string) {
    return request<{ message: ChatMessage }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      { method: 'POST', body: JSON.stringify({ text }) },
      token
    );
  },
  askMatch(matchId: string, question: string, token?: string | null) {
    return request<{ answer: string; grounded: boolean; provider: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/ask`,
      { method: 'POST', body: JSON.stringify({ question }) },
      token
    );
  },
  simulate(
    matchId: string,
    payload: { action?: 'step' | 'pause' | 'resume' | 'reset'; outcome?: string },
    token: string
  ) {
    return request<{ status: string; ball?: BallRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },
  getAdminStats(token: string) {
    return request<AdminStats>('/api/admin/stats', {}, token);
  },
  getVapidKey() {
    return request<{ publicKey: string }>('/api/push/vapid-key');
  },
  subscribePush(subscription: PushSubscriptionJSON, matchId: string, token?: string | null) {
    return request<{ subscribed: boolean }>(
      '/api/push/subscribe',
      { method: 'POST', body: JSON.stringify({ subscription, matchId }) },
      token
    );
  },
};

export type WsInboundEvent =
  | ({ type: 'ball'; seq: number } & BallRecord)
  | { type: 'commentary'; seq: number; ballId: string; commentary: string }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'prediction_scored'; innings: 1 | 2; over: number; totalRuns: number }
  | { type: 'innings_summary'; summary: InningsSummary }
  | { type: 'cycle_reset'; cycle: number }
  | { type: 'connected'; matchId: string };

export function buildWsUrl(matchId: string, sinceSeq: number): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${sinceSeq}`;
}
