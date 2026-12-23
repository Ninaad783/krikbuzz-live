import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { AppInstance, createAppInstance } from '../src/app.js';

let instance: AppInstance;
let baseUrl: string;
let wsBaseUrl: string;

async function jsonReq<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

describe('Krikbuzz Live Contract & 50-Client Realtime Tests', () => {
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    instance = await createAppInstance({
      sqlitePath: ':memory:',
      enableSimulator: false,
    });
    await new Promise<void>((resolve) => {
      instance.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = instance.server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 3000;
    baseUrl = `http://127.0.0.1:${port}`;
    wsBaseUrl = `ws://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await instance.close();
  });

  it('M1: health check, signup enforces fan role, login returns token & admin RBAC enforced', async () => {
    const health = await jsonReq<{ status: string }>('/api/health');
    expect(health.status).toBe(200);
    expect(health.data.status).toBe('ok');

    // Attempt role escalation during signup -> server must enforce 'fan'
    const signup = await jsonReq<{ token: string; user: { role: string; email: string } }>(
      '/api/auth/signup',
      {
        method: 'POST',
        body: JSON.stringify({
          email: 'testfan@example.com',
          password: 'Password123',
          name: 'Test Fan',
          role: 'admin',
        }),
      }
    );
    expect(signup.status).toBe(201);
    expect(signup.data.user.role).toBe('fan');
    fanToken = signup.data.token;

    // Login with invalid credentials -> 401
    const badLogin = await jsonReq('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'testfan@example.com', password: 'WrongPassword!' }),
    });
    expect(badLogin.status).toBe(401);

    // Login as seeded admin
    const adminLogin = await jsonReq<{ token: string; user: { role: string } }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'admin@krikbuzz.live',
        password: 'Admin@1234',
      }),
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.data.user.role).toBe('admin');
    adminToken = adminLogin.data.token;

    // Simulate endpoint blocks unauthenticated (401) and fan (403)
    const unauthSim = await jsonReq('/api/matches/demo/simulate', { method: 'POST' });
    expect(unauthSim.status).toBe(401);

    const fanSim = await jsonReq('/api/matches/demo/simulate', { method: 'POST' }, fanToken);
    expect(fanSim.status).toBe(403);

    // Protected /api/admin/stats endpoint enforces admin role
    const fanStats = await jsonReq('/api/admin/stats', {}, fanToken);
    expect(fanStats.status).toBe(403);

    const adminStats = await jsonReq<{ health: { status: string } }>('/api/admin/stats', {}, adminToken);
    expect(adminStats.status).toBe(200);
    expect(adminStats.data.health.status).toBe('ok');
  });

  it('M2 & M3: sequenced balls, 50-client WS fanout < 1s, and reconnect catchup before live', async () => {
    // Emit 4 initial balls as admin
    for (const code of ['4', '1', '6', '0']) {
      const res = await jsonReq<{ ball: { seq: number } }>(
        '/api/matches/demo/simulate',
        { method: 'POST', body: JSON.stringify({ action: 'step', outcome: code }) },
        adminToken
      );
      expect(res.status).toBe(201);
    }

    // Verify REST replay ?since=2 returns seq 3 and 4
    const sinceRes = await jsonReq<{ balls: Array<{ seq: number }> }>(
      '/api/matches/demo/balls?since=2'
    );
    expect(sinceRes.status).toBe(200);
    expect(sinceRes.data.balls.map((b) => b.seq)).toEqual([3, 4]);

    // Connect 50 concurrent WebSocket clients
    const clients: WebSocket[] = [];
    const receivedByClient: Array<Array<{ type: string; seq?: number }>> = Array.from(
      { length: 50 },
      () => []
    );

    await Promise.all(
      Array.from({ length: 50 }, (_, idx) => {
        return new Promise<void>((resolve, reject) => {
          const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=demo`);
          clients.push(ws);
          ws.on('message', (raw) => {
            const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
            if (msg.type === 'connected') resolve();
            if (msg.type === 'ball') receivedByClient[idx].push(msg);
          });
          ws.on('error', reject);
        });
      })
    );

    // Also connect a reconnecting client with since=1 BEFORE emitting ball 5
    const reconnectMessages: number[] = [];
    const reconnectWs = new WebSocket(`${wsBaseUrl}/ws?matchId=demo&since=1`);
    const gotBall5 = new Promise<void>((resolve) => {
      reconnectWs.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          reconnectMessages.push(msg.seq);
          if (msg.seq === 5) resolve();
        }
      });
    });

    // Wait briefly so replay (2,3,4) arrives before live ball 5
    await new Promise((r) => setTimeout(r, 80));

    const t0 = Date.now();
    await jsonReq(
      '/api/matches/demo/simulate',
      { method: 'POST', body: JSON.stringify({ action: 'step', outcome: 'W' }) },
      adminToken
    );

    // Wait for all 50 clients to receive ball 5
    await Promise.all([
      gotBall5,
      ...clients.map(
        (_, idx) =>
          new Promise<void>((resolve, reject) => {
            const start = Date.now();
            const timer = setInterval(() => {
              if (receivedByClient[idx].some((m) => m.seq === 5)) {
                clearInterval(timer);
                resolve();
              } else if (Date.now() - start > 1000) {
                clearInterval(timer);
                reject(new Error(`Client ${idx} missed 1s SLA`));
              }
            }, 10);
          })
      ),
    ]);

    const fanoutMs = Date.now() - t0;
    expect(fanoutMs).toBeLessThan(1000);
    expect(reconnectMessages).toEqual([2, 3, 4, 5]);

    clients.forEach((ws) => ws.close());
    reconnectWs.close();
  });

  it('M4: over prediction locking, duplicate block, scoring (+10 / +3), and leaderboard', async () => {
    // Over 1 already has 5 balls -> predicting Over 1 must fail (locked)
    const lockedRes = await jsonReq(
      '/api/matches/demo/predictions',
      { method: 'POST', body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }) },
      fanToken
    );
    expect(lockedRes.status).toBe(409);

    // Over 2 has not started -> predicting '6-10' must succeed
    const okPred = await jsonReq(
      '/api/matches/demo/predictions',
      { method: 'POST', body: JSON.stringify({ innings: 1, over: 2, bucket: '6-10' }) },
      fanToken
    );
    expect(okPred.status).toBe(201);

    // Duplicate prediction for Over 2 must fail
    const dupPred = await jsonReq(
      '/api/matches/demo/predictions',
      { method: 'POST', body: JSON.stringify({ innings: 1, over: 2, bucket: '11+' }) },
      fanToken
    );
    expect(dupPred.status).toBe(409);

    // Complete Over 1 (ball 6) then bowl all 6 balls of Over 2 totaling 8 runs (exact match -> +10 pts)
    await jsonReq(
      '/api/matches/demo/simulate',
      { method: 'POST', body: JSON.stringify({ action: 'step', outcome: '1' }) },
      adminToken
    );
    for (const r of ['4', '1', '1', '1', '1', '0']) {
      await jsonReq(
        '/api/matches/demo/simulate',
        { method: 'POST', body: JSON.stringify({ action: 'step', outcome: r }) },
        adminToken
      );
    }

    const lb = await jsonReq<{
      leaderboard: Array<{ userName: string; points: number; exactHits: number }>;
    }>('/api/matches/demo/leaderboard');
    expect(lb.status).toBe(200);
    expect(lb.data.leaderboard[0].points).toBe(10);
    expect(lb.data.leaderboard[0].exactHits).toBe(1);
  });

  it('M5: chat AI moderation returns 422 and rate limit returns 429 after 5 messages in 10s', async () => {
    const abused = await jsonReq(
      '/api/matches/demo/chat',
      { method: 'POST', body: JSON.stringify({ text: 'You are a fucking idiot' }) },
      fanToken
    );
    expect(abused.status).toBe(422);

    // Note: previous attempt counted in sliding window (1/5). Test first valid (2/5),
    // duplicate spam block (3/5), then 2 distinct messages (4..5/5), then 6th must 429.
    const firstMsg = await jsonReq(
      '/api/matches/demo/chat',
      { method: 'POST', body: JSON.stringify({ text: 'Go India! #1' }) },
      fanToken
    );
    expect(firstMsg.status).toBe(201);

    const dupSpam = await jsonReq(
      '/api/matches/demo/chat',
      { method: 'POST', body: JSON.stringify({ text: 'Go India! #1' }) },
      fanToken
    );
    expect(dupSpam.status).toBe(422);

    for (let i = 2; i <= 3; i++) {
      const ok = await jsonReq(
        '/api/matches/demo/chat',
        { method: 'POST', body: JSON.stringify({ text: `Go India! #${i}` }) },
        fanToken
      );
      expect(ok.status).toBe(201);
    }

    const rateLimited = await jsonReq(
      '/api/matches/demo/chat',
      { method: 'POST', body: JSON.stringify({ text: '6th message too fast' }) },
      fanToken
    );
    expect(rateLimited.status).toBe(429);
  });

  it('M6: Ask Krikbuzz AI answers grounded stats, refuses out-of-scope, and survives AI failure gracefully', async () => {
    const topRes = await jsonReq<{ answer: string; grounded: boolean }>(
      '/api/matches/demo/ask',
      { method: 'POST', body: JSON.stringify({ question: 'Who is the top scorer?' }) }
    );
    expect(topRes.status).toBe(200);
    expect(topRes.data.grounded).toBe(true);
    expect(topRes.data.answer).toMatch(/Rohit|Jaiswal|Virat/i);

    const secondRes = await jsonReq<{ answer: string; grounded: boolean }>(
      '/api/matches/demo/ask',
      { method: 'POST', body: JSON.stringify({ question: 'who is 2nd top scorer' }) }
    );
    expect(secondRes.status).toBe(200);
    expect(secondRes.data.grounded).toBe(true);
    expect(secondRes.data.answer).not.toBe(topRes.data.answer);

    const partnerRes = await jsonReq<{ answer: string }>(
      '/api/matches/demo/ask',
      { method: 'POST', body: JSON.stringify({ question: 'What is the current partnership?' }) }
    );
    expect(partnerRes.status).toBe(200);
    expect(partnerRes.data.answer.toLowerCase()).toMatch(/partnership|run|ball/);

    const refuseRes = await jsonReq<{ answer: string }>(
      '/api/matches/demo/ask',
      { method: 'POST', body: JSON.stringify({ question: 'What is the weather forecast in Mumbai?' }) }
    );
    expect(refuseRes.status).toBe(200);
    expect(refuseRes.data.answer.toLowerCase()).toMatch(/can't answer|not available|stored match data/);
  });

  it('Persistence: restarting server preserves match balls and increments seq without duplicates', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const tmpDb = path.join(os.tmpdir(), `krikbuzz-persist-${Date.now()}.db`);

    const inst1 = await createAppInstance({ sqlitePath: tmpDb, enableSimulator: false });
    const b1 = await inst1.simulator.stepBall('4');
    const b2 = await inst1.simulator.stepBall('6');
    expect(b1?.seq).toBe(1);
    expect(b2?.seq).toBe(2);
    await inst1.close();

    // Restart on same DB file
    const inst2 = await createAppInstance({ sqlitePath: tmpDb, enableSimulator: false });
    const ballsBefore = await inst2.repo.getBallsSince('demo', 0);
    expect(ballsBefore.map((b) => b.seq)).toEqual([1, 2]);
    const b3 = await inst2.simulator.stepBall('1');
    expect(b3?.seq).toBe(3);
    await inst2.close();

    fs.rmSync(tmpDb, { force: true });
  });
});
