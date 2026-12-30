import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';

export type Db = Database.Database;

/** Append only. Never edit one that has shipped: add another. */
const MIGRATIONS = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;

  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    plex_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
    owner INTEGER NOT NULL DEFAULT 0 CHECK (owner IN (0, 1)),
    created_at INTEGER NOT NULL,
    CHECK (owner = 0 OR role = 'admin')
  ) STRICT;
  CREATE UNIQUE INDEX one_owner ON users (owner) WHERE owner = 1;

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX sessions_user ON sessions (user_id);

  -- credentials is always encrypted, see secrets.ts
  CREATE TABLE connections (
    service TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    credentials TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  ) STRICT;
  `,
  `
  -- encrypted, see secrets.ts. Used to check that people still have access.
  ALTER TABLE users ADD COLUMN plex_token TEXT;
  ALTER TABLE users ADD COLUMN access_checked_at INTEGER NOT NULL DEFAULT 0;
  `,
];

export function openDb(dataDir: string): Db {
  if (dataDir === ':memory:') return migrate(new Database(':memory:'));
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  return migrate(new Database(join(dataDir, 'lookerr.db')));
}

export function migrate(db: Db): Db {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  const current = db.pragma('user_version', { simple: true }) as number;
  if (current > MIGRATIONS.length) {
    throw new Error('This data was written by a newer Lookerr. Update Lookerr to open it.');
  }
  MIGRATIONS.slice(current).forEach((sql, i) => {
    db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${current + i + 1}`);
    })();
  });
  return db;
}

export function getSetting(db: Db, key: string): string | undefined {
  return db.prepare<[string], { value: string }>('SELECT value FROM settings WHERE key = ?').get(key)?.value;
}

export function setSetting(db: Db, key: string, value: string): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}
