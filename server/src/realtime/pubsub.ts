import { EventEmitter } from 'node:events';
import { Redis } from 'ioredis';
import { config } from '../config.js';
import { BallRecord, ChatMessage, InningsSummary } from '../cricket/types.js';

export type MatchRealtimeEvent =
  | { type: 'ball'; matchId: string; seq: number; ball: BallRecord }
  | { type: 'commentary'; matchId: string; seq: number; ballId: string; commentary: string }
  | { type: 'chat'; matchId: string; message: ChatMessage }
  | { type: 'prediction_scored'; matchId: string; innings: 1 | 2; over: number; totalRuns: number }
  | { type: 'innings_summary'; matchId: string; summary: InningsSummary }
  | { type: 'cycle_reset'; matchId: string; cycle: number };

export interface PubSubBus {
  mode: 'redis' | 'memory';
  publish(matchId: string, event: MatchRealtimeEvent): Promise<void>;
  subscribe(handler: (event: MatchRealtimeEvent) => void): () => void;
  close(): Promise<void>;
}

const CHANNEL_PREFIX = 'krikbuzz:match:';

export function createPubSubBus(): PubSubBus {
  if (config.redisUrl) {
    const pub = new Redis(config.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
    const sub = new Redis(config.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
    const emitter = new EventEmitter();

    pub.on('error', (err: Error) => console.warn('[redis-pub] error:', err.message));
    sub.on('error', (err: Error) => console.warn('[redis-sub] error:', err.message));

    void sub.connect().then(() => sub.psubscribe(`${CHANNEL_PREFIX}*`)).catch((err: Error) => {
      console.warn('[redis-sub] connect failed:', err.message);
    });
    void pub.connect().catch((err: Error) => {
      console.warn('[redis-pub] connect failed:', err.message);
    });

    sub.on('pmessage', (_pattern: string, _channel: string, raw: string) => {
      try {
        const parsed = JSON.parse(raw) as MatchRealtimeEvent;
        emitter.emit('event', parsed);
      } catch {
        // Ignore malformed messages
      }
    });

    return {
      mode: 'redis',
      async publish(matchId, event) {
        await pub.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(event));
      },
      subscribe(handler) {
        emitter.on('event', handler);
        return () => emitter.off('event', handler);
      },
      async close() {
        await Promise.allSettled([pub.quit(), sub.quit()]);
      },
    };
  }

  const emitter = new EventEmitter();
  emitter.setMaxListeners(100);

  return {
    mode: 'memory',
    async publish(_matchId, event) {
      emitter.emit('event', event);
    },
    subscribe(handler) {
      emitter.on('event', handler);
      return () => emitter.off('event', handler);
    },
    async close() {
      emitter.removeAllListeners();
    },
  };
}
