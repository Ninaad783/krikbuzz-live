import cors from 'cors';
import express, { Express } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { config } from './config.js';
import { MatchSimulator } from './cricket/simulator.js';
import { createDb, DbClient } from './db/index.js';
import { MatchRepository } from './db/repository.js';
import { initSchemaAndSeed } from './db/schema.js';
import { createPubSubBus, PubSubBus } from './realtime/pubsub.js';
import { PushService } from './realtime/push.js';
import { WsHub } from './realtime/wsHub.js';
import { createApiRouter } from './routes/api.js';

export interface AppInstance {
  app: Express;
  server: http.Server;
  db: DbClient;
  repo: MatchRepository;
  pubsub: PubSubBus;
  wsHub: WsHub;
  simulator: MatchSimulator;
  push: PushService;
  close(): Promise<void>;
}

export async function createAppInstance(options: {
  sqlitePath?: string;
  enableSimulator?: boolean;
  simIntervalMs?: number;
} = {}): Promise<AppInstance> {
  const db = createDb(options.sqlitePath);
  await initSchemaAndSeed(db);

  const repo = new MatchRepository(db);
  const pubsub = createPubSubBus();
  const push = new PushService(repo);
  let wsHubRef: WsHub | null = null;
  const simulator = new MatchSimulator(
    repo,
    pubsub,
    push,
    'demo',
    options.simIntervalMs ?? config.simIntervalMs,
    () => wsHubRef?.getConnectedCount('demo') ?? 0
  );

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/api',
    createApiRouter({
      repo,
      pubsub,
      simulator,
      push,
      getWsHub: () => wsHubRef,
    })
  );

  // Serve built React PWA static assets when present (production / preview)
  const clientDistDir = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wsHub = new WsHub(server, repo, pubsub);
  wsHubRef = wsHub;

  const shouldRunSim = options.enableSimulator ?? !config.disableSimulator;
  if (shouldRunSim) {
    simulator.start();
  }

  return {
    app,
    server,
    db,
    repo,
    pubsub,
    wsHub,
    simulator,
    push,
    async close() {
      simulator.stop();
      await wsHub.close();
      await pubsub.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await db.close();
    },
  };
}
