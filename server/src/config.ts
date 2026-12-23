import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'krikbuzz-dev-secret-change-me-in-prod',
  databaseUrl: process.env.DATABASE_URL || '',
  sqlitePath: process.env.SQLITE_PATH || path.resolve(process.cwd(), 'data', 'krikbuzz.db'),
  redisUrl: process.env.REDIS_URL || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
  openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
  openrouterModel: process.env.OPENROUTER_MODEL || 'google/gemini-2.0-flash-001',
  simIntervalMs: Math.max(500, Math.min(3000, Number(process.env.SIM_INTERVAL_MS || 2500))),
  simOversPerInnings: Math.max(2, Math.min(20, Number(process.env.SIM_OVERS_PER_INNINGS || 6))),
  disableSimulator: process.env.DISABLE_SIMULATOR === 'true',
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
  vapidSubject: process.env.VAPID_SUBJECT || 'mailto:admin@krikbuzz.live',
  instanceId: process.env.INSTANCE_ID || `inst-${Math.random().toString(36).slice(2, 8)}`,
};
