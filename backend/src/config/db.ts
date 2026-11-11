import pg from 'pg';
import { env } from './env.js';

export const pool = new pg.Pool({ connectionString: env.databaseUrl });

export const query = <T extends pg.QueryResultRow = any>(text: string, params?: unknown[]) =>
  pool.query<T>(text, params);

export async function initDb(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS nodes (
      id SERIAL PRIMARY KEY,
      owner_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      parent_id INT REFERENCES nodes(id) ON DELETE RESTRICT,
      type TEXT NOT NULL CHECK (type IN ('file','folder')),
      name TEXT NOT NULL,
      s3_key TEXT,
      size BIGINT DEFAULT 0,
      mime TEXT,
      status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('pending','ready','error','trashed')),
      created_at TIMESTAMPTZ DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS shares (
      node_id INT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('read','edit')),
      PRIMARY KEY (node_id, user_id)
    );
  `);
}