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
      parent_id INT REFERENCES nodes(id) ON DELETE CASCADE,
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

  await query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'nodes'::regclass
          AND conname = 'nodes_parent_id_fkey'
          AND confdeltype <> 'c'
      ) THEN
        ALTER TABLE nodes DROP CONSTRAINT nodes_parent_id_fkey;
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'nodes'::regclass
          AND conname = 'nodes_parent_id_fkey'
          AND confdeltype = 'c'
      ) THEN
        ALTER TABLE nodes
          ADD CONSTRAINT nodes_parent_id_fkey
          FOREIGN KEY (parent_id) REFERENCES nodes(id) ON DELETE CASCADE;
      END IF;
    END
    $$;
  `);

  await query(`
    DROP INDEX IF EXISTS nodes_owner_parent_name_unique_idx;
    CREATE UNIQUE INDEX nodes_owner_parent_name_unique_idx
    ON nodes (owner_id, parent_id, name) NULLS NOT DISTINCT
    WHERE status <> 'trashed' AND NOT (type = 'file' AND status = 'error');
  `);
}
