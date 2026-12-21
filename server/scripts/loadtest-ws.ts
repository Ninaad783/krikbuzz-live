import { WebSocket } from 'ws';
import { createAppInstance } from '../src/app.js';

async function main() {
  const targetUrl = process.env.LOADTEST_URL;
  let localApp: Awaited<ReturnType<typeof createAppInstance>> | null = null;
  let baseUrl = targetUrl || '';
  let wsBaseUrl = '';

  if (!targetUrl) {
    localApp = await createAppInstance({ sqlitePath: ':memory:', enableSimulator: false });
    await new Promise<void>((resolve) => localApp!.server.listen(0, '127.0.0.1', () => resolve()));
    const addr = localApp.server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 3000;
    baseUrl = `http://127.0.0.1:${port}`;
    wsBaseUrl = `ws://127.0.0.1:${port}`;
  } else {
    wsBaseUrl = targetUrl.replace(/^http/, 'ws');
  }

  try {
    // Login as admin to trigger deterministic ball steps
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.ADMIN_EMAIL || 'admin@krikbuzz.live',
        password: process.env.ADMIN_PASSWORD || 'Admin@1234',
      }),
    });
    const loginData = (await loginRes.json()) as { token?: string };
    if (!loginData.token) throw new Error('Failed to authenticate admin for load test');
    const token = loginData.token;

    const CLIENT_COUNT = 50;
    const BALLS_TO_SEND = 5;
    const receivedSeqs: number[][] = Array.from({ length: CLIENT_COUNT }, () => []);
    const latenciesMs: number[] = [];

    const sockets = await Promise.all(
      Array.from({ length: CLIENT_COUNT }, (_, idx) => {
        return new Promise<WebSocket>((resolve, reject) => {
          const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=demo`);
          ws.on('message', (raw) => {
            const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
            if (msg.type === 'connected') resolve(ws);
            if (msg.type === 'ball' && typeof msg.seq === 'number') {
              receivedSeqs[idx].push(msg.seq);
            }
          });
          ws.on('error', reject);
        });
      })
    );

    const expectedSeqs: number[] = [];
    for (let i = 0; i < BALLS_TO_SEND; i++) {
      const t0 = Date.now();
      const stepRes = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'step', outcome: i % 2 === 0 ? '4' : '1' }),
      });
      const stepData = (await stepRes.json()) as { ball?: { seq: number } };
      const targetSeq = stepData.ball!.seq;
      expectedSeqs.push(targetSeq);

      // Wait until all 50 clients receive targetSeq
      await Promise.all(
        sockets.map(
          (_, idx) =>
            new Promise<void>((resolve, reject) => {
              const start = Date.now();
              const timer = setInterval(() => {
                if (receivedSeqs[idx].includes(targetSeq)) {
                  clearInterval(timer);
                  resolve();
                } else if (Date.now() - start > 2000) {
                  clearInterval(timer);
                  reject(new Error(`Client ${idx} timed out waiting for seq ${targetSeq}`));
                }
              }, 5);
            })
        )
      );
      latenciesMs.push(Date.now() - t0);
    }

    let duplicates = 0;
    let missing = 0;
    for (const seqList of receivedSeqs) {
      const unique = new Set(seqList);
      duplicates += seqList.length - unique.size;
      for (const s of expectedSeqs) {
        if (!unique.has(s)) missing += 1;
      }
    }

    const maxLatency = Math.max(...latenciesMs);
    const avgLatency = Math.round(latenciesMs.reduce((a, b) => a + b, 0) / latenciesMs.length);

    console.log(
      JSON.stringify(
        {
          clients: CLIENT_COUNT,
          ballsBroadcast: BALLS_TO_SEND,
          avgFanoutMs: avgLatency,
          maxFanoutMs: maxLatency,
          missingDeliveries: missing,
          duplicateDeliveries: duplicates,
          passedUnder1000ms: maxLatency < 1000 && missing === 0 && duplicates === 0,
        },
        null,
        2
      )
    );

    sockets.forEach((ws) => ws.close());
    if (maxLatency >= 1000 || missing > 0 || duplicates > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (localApp) await localApp.close();
  }
}

void main();
