import http from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { BallRecord } from '../cricket/types.js';
import { MatchRepository } from '../db/repository.js';
import { MatchRealtimeEvent, PubSubBus } from './pubsub.js';

interface ClientMeta {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  buffer: MatchRealtimeEvent[];
}

function serializeBallMessage(ball: BallRecord) {
  return JSON.stringify({
    ...ball,
    type: 'ball',
    seq: ball.seq,
  });
}

function serializeEvent(event: MatchRealtimeEvent): string {
  if (event.type === 'ball') {
    return serializeBallMessage(event.ball);
  }
  return JSON.stringify(event);
}

export class WsHub {
  private wss: WebSocketServer;
  private clientsByMatch = new Map<string, Set<ClientMeta>>();
  private unsubscribePubSub: () => void;
  private heartbeatTimer: NodeJS.Timeout;

  constructor(
    server: http.Server,
    private readonly repo: MatchRepository,
    private readonly pubsub: PubSubBus
  ) {
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      this.wss.handleUpgrade(req, socket, head, (ws) => {
        void this.handleConnection(ws, url);
      });
    });

    this.unsubscribePubSub = this.pubsub.subscribe((event) => {
      this.dispatchToMatch(event);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const set of this.clientsByMatch.values()) {
        for (const client of set) {
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 25000);
  }

  private async handleConnection(ws: WebSocket, url: URL): Promise<void> {
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceParam = url.searchParams.get('since');
    const hasSince = sinceParam !== null && sinceParam !== '';
    const sinceSeq = hasSince ? Math.max(0, Number.parseInt(sinceParam, 10) || 0) : 0;

    const client: ClientMeta = {
      ws,
      matchId,
      lastSentSeq: sinceSeq,
      replaying: hasSince,
      buffer: [],
    };

    let set = this.clientsByMatch.get(matchId);
    if (!set) {
      set = new Set();
      this.clientsByMatch.set(matchId, set);
    }
    set.add(client);

    ws.on('close', () => {
      this.clientsByMatch.get(matchId)?.delete(client);
    });

    ws.on('error', () => {
      this.clientsByMatch.get(matchId)?.delete(client);
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; since?: number };
        if (msg.type === 'sync' && typeof msg.since === 'number') {
          void this.replayForClient(client, msg.since);
        }
      } catch {
        // Ignore invalid client messages
      }
    });

    if (hasSince) {
      await this.replayForClient(client, sinceSeq);
    } else {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'connected', matchId }));
      }
    }
  }

  private async replayForClient(client: ClientMeta, sinceSeq: number): Promise<void> {
    client.replaying = true;
    try {
      const missed = await this.repo.getBallsSince(client.matchId, sinceSeq);
      for (const ball of missed) {
        if (client.ws.readyState !== WebSocket.OPEN) return;
        if (ball.seq > client.lastSentSeq) {
          client.ws.send(serializeBallMessage(ball));
          client.lastSentSeq = ball.seq;
        }
      }

      // Flush any live events buffered during async DB replay, strictly ordered
      const buffered = client.buffer.splice(0, client.buffer.length);
      for (const evt of buffered) {
        this.sendEventToClient(client, evt);
      }
    } finally {
      client.replaying = false;
    }
  }

  private dispatchToMatch(event: MatchRealtimeEvent): void {
    const clients = this.clientsByMatch.get(event.matchId);
    if (!clients || clients.size === 0) return;

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (client.replaying) {
        client.buffer.push(event);
        continue;
      }
      this.sendEventToClient(client, event);
    }
  }

  private sendEventToClient(client: ClientMeta, event: MatchRealtimeEvent): void {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    if (event.type === 'ball') {
      if (event.seq <= client.lastSentSeq) return;
      client.lastSentSeq = event.seq;
    }
    client.ws.send(serializeEvent(event));
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) return this.clientsByMatch.get(matchId)?.size ?? 0;
    let total = 0;
    for (const s of this.clientsByMatch.values()) total += s.size;
    return total;
  }

  async close(): Promise<void> {
    clearInterval(this.heartbeatTimer);
    this.unsubscribePubSub();
    await new Promise<void>((resolve) => {
      this.wss.close(() => resolve());
    });
  }
}
