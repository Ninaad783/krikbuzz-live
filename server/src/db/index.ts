import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import pg from 'pg';
import { config } from '../config.js';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: typeof DatabaseSyncType };

export type SqlParam = string | number | boolean | null;

export interface DbClient {
  dialect: 'sqlite' | 'postgres';
  exec(sql: string): Promise<void>;
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | undefined>;
  run(sql: string, params?: SqlParam[]): Promise<{ changes: number }>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

function toPgSql(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function normalizeSqliteParams(params: SqlParam[]): Array<string | number | null> {
  return params.map((p) => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p === undefined ? null : p;
  });
}

class SqliteDb implements DbClient {
  dialect: 'sqlite' = 'sqlite';
  private db: DatabaseSyncType;

  constructor(filePath: string) {
    if (filePath !== ':memory:') {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
    }
    this.db = new DatabaseSync(filePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    return stmt.all(...normalizeSqliteParams(params)) as T[];
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const stmt = this.db.prepare(sql);
    return stmt.get(...normalizeSqliteParams(params)) as T | undefined;
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const stmt = this.db.prepare(sql);
    const res = stmt.run(...normalizeSqliteParams(params));
    return { changes: Number(res.changes ?? 0) };
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn(this);
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresDb implements DbClient {
  dialect: 'postgres' = 'postgres';
  private pool: pg.Pool;

  constructor(connectionString: string) {
    const disableSsl =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1') ||
      connectionString.includes('.railway.internal') ||
      connectionString.includes('sslmode=disable');

    this.pool = new pg.Pool({
      connectionString,
      ssl: disableSsl ? undefined : { rejectUnauthorized: false },
    });
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const res = await this.pool.query(toPgSql(sql), params);
    return res.rows as T[];
  }

  async get<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
    const rows = await this.query<T>(sql, params);
    return rows[0];
  }

  async run(sql: string, params: SqlParam[] = []): Promise<{ changes: number }> {
    const res = await this.pool.query(toPgSql(sql), params);
    return { changes: res.rowCount ?? 0 };
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const txWrapper: DbClient = {
      dialect: 'postgres',
      exec: async (sql) => { await client.query(sql); },
      query: async <R>(sql: string, params: SqlParam[] = []) => {
        const res = await client.query(toPgSql(sql), params);
        return res.rows as R[];
      },
      get: async <R>(sql: string, params: SqlParam[] = []) => {
        const res = await client.query(toPgSql(sql), params);
        return res.rows[0] as R | undefined;
      },
      run: async (sql: string, params: SqlParam[] = []) => {
        const res = await client.query(toPgSql(sql), params);
        return { changes: res.rowCount ?? 0 };
      },
      transaction: async (inner) => inner(txWrapper),
      close: async () => {},
    };
    try {
      await client.query('BEGIN');
      const result = await fn(txWrapper);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createDb(overrideSqlitePath?: string): DbClient {
  if (!overrideSqlitePath && config.databaseUrl.startsWith('postgres')) {
    return new PostgresDb(config.databaseUrl);
  }
  return new SqliteDb(overrideSqlitePath ?? config.sqlitePath);
}
