import crypto from 'node:crypto';
import { config } from '../config.js';
import { TeamInfo } from '../cricket/types.js';
import { DbClient } from './index.js';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export const INDIA_TEAM: TeamInfo = {
  code: 'IND',
  name: 'India',
  color: '#0ea5e9',
  players: [
    'Rohit Sharma',
    'Yashasvi Jaiswal',
    'Virat Kohli',
    'Suryakumar Yadav',
    'Rishabh Pant',
    'Hardik Pandya',
    'Ravindra Jadeja',
    'Axar Patel',
    'Kuldeep Yadav',
    'Jasprit Bumrah',
    'Arshdeep Singh',
  ],
  bowlers: ['Jasprit Bumrah', 'Arshdeep Singh', 'Hardik Pandya', 'Axar Patel', 'Kuldeep Yadav'],
};

export const AUSTRALIA_TEAM: TeamInfo = {
  code: 'AUS',
  name: 'Australia',
  color: '#eab308',
  players: [
    'Travis Head',
    'Mitchell Marsh',
    'Steve Smith',
    'Glenn Maxwell',
    'Marcus Stoinis',
    'Tim David',
    'Matthew Wade',
    'Pat Cummins',
    'Mitchell Starc',
    'Adam Zampa',
    'Josh Hazlewood',
  ],
  bowlers: ['Mitchell Starc', 'Pat Cummins', 'Josh Hazlewood', 'Adam Zampa', 'Glenn Maxwell'],
};

export async function initSchemaAndSeed(db: DbClient): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      venue TEXT NOT NULL,
      format TEXT NOT NULL,
      overs_per_innings INTEGER NOT NULL,
      status TEXT NOT NULL,
      current_cycle INTEGER NOT NULL DEFAULT 1,
      team_a_json TEXT NOT NULL,
      team_b_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS innings (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      cycle INTEGER NOT NULL,
      innings_num INTEGER NOT NULL,
      batting_team_code TEXT NOT NULL,
      bowling_team_code TEXT NOT NULL,
      runs INTEGER NOT NULL DEFAULT 0,
      wickets INTEGER NOT NULL DEFAULT 0,
      legal_balls INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE (match_id, cycle, innings_num)
    );

    CREATE TABLE IF NOT EXISTS balls (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      cycle INTEGER NOT NULL DEFAULT 1,
      seq INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      over_num INTEGER NOT NULL,
      ball_in_over INTEGER NOT NULL,
      legal_ball_count INTEGER NOT NULL,
      batter TEXT NOT NULL,
      non_striker TEXT NOT NULL,
      bowler TEXT NOT NULL,
      runs INTEGER NOT NULL,
      batter_runs INTEGER NOT NULL,
      extra_runs INTEGER NOT NULL,
      extra_type TEXT NOT NULL,
      is_legal INTEGER NOT NULL,
      is_wicket INTEGER NOT NULL,
      wicket_type TEXT NOT NULL,
      dismissed_player TEXT,
      shot TEXT NOT NULL,
      commentary TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (match_id, seq)
    );

    CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq);
    CREATE INDEX IF NOT EXISTS idx_balls_match_cycle ON balls (match_id, cycle, seq);

    CREATE TABLE IF NOT EXISTS ai_commentary (
      ball_id TEXT PRIMARY KEY REFERENCES balls(id) ON DELETE CASCADE,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      provider TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      cycle INTEGER NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_name TEXT NOT NULL,
      innings INTEGER NOT NULL,
      over_num INTEGER NOT NULL,
      bucket TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      actual_runs INTEGER,
      actual_bucket TEXT,
      points_awarded INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE (match_id, cycle, user_id, innings, over_num)
    );

    CREATE INDEX IF NOT EXISTS idx_pred_match_cycle ON predictions (match_id, cycle, innings, over_num);

    CREATE TABLE IF NOT EXISTS leaderboard_scores (
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_name TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      exact_hits INTEGER NOT NULL DEFAULT 0,
      close_hits INTEGER NOT NULL DEFAULT 0,
      predictions_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (match_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_lb_match_points ON leaderboard_scores (match_id, points DESC, exact_hits DESC);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chat_match_created ON chat_messages (match_id, created_at);

    CREATE TABLE IF NOT EXISTS innings_summaries (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      cycle INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      batting_team TEXT NOT NULL,
      runs INTEGER NOT NULL,
      wickets INTEGER NOT NULL,
      overs TEXT NOT NULL,
      summary_text TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (match_id, cycle, innings)
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      endpoint TEXT NOT NULL UNIQUE,
      keys_json TEXT NOT NULL,
      user_id TEXT,
      match_id TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const now = new Date().toISOString();

  // Seed admin and fan demo accounts if absent
  const adminExisting = await db.get('SELECT id FROM users WHERE email = ?', ['admin@krikbuzz.live']);
  if (!adminExisting) {
    await db.run(
      'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ['user-admin-1', 'admin@krikbuzz.live', 'Match Referee (Admin)', hashPassword('Admin@1234'), 'admin', now]
    );
  }

  const fanExisting = await db.get('SELECT id FROM users WHERE email = ?', ['fan@krikbuzz.live']);
  if (!fanExisting) {
    await db.run(
      'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ['user-fan-1', 'fan@krikbuzz.live', 'Aarav (Superfan)', hashPassword('Fan@1234'), 'fan', now]
    );
  }

  // Seed always-live demo match with id 'demo'
  const demoExisting = await db.get('SELECT id FROM matches WHERE id = ?', ['demo']);
  if (!demoExisting) {
    await db.run(
      `INSERT INTO matches (id, title, venue, format, overs_per_innings, status, current_cycle, team_a_json, team_b_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'demo',
        'IND vs AUS · Krikbuzz Super Sixes',
        'Wankhede Stadium, Mumbai',
        `T${config.simOversPerInnings}`,
        config.simOversPerInnings,
        'live',
        1,
        JSON.stringify(INDIA_TEAM),
        JSON.stringify(AUSTRALIA_TEAM),
        now,
      ]
    );
  }
}
