import { createHash, randomBytes } from 'node:crypto';
import type { CurrentUser, Role } from '@lookerr/shared';
import type { Db } from './db.ts';

const DAY = 86_400_000;
/** Signed out after this long without a visit. */
export const IDLE_LIMIT = 14 * DAY;
/** Must sign in again after this long, however active. */
export const TOTAL_LIMIT = 90 * DAY;
const TOUCH_EVERY = 3_600_000;

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

interface Row {
  id: number;
  name: string;
  role: Role;
  owner: 0 | 1;
  created_at: number;
  last_seen_at: number;
}

/** Only a hash is stored, so a leaked database can't be used to sign in. */
export class Sessions {
  #db: Db;

  constructor(db: Db) {
    this.#db = db;
  }

  create(userId: number, now = Date.now()): string {
    const token = newToken();
    this.#db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    this.#db
      .prepare(
        'INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(hashToken(token), userId, now, now, now + IDLE_LIMIT);
    return token;
  }

  /** The role is read fresh every time, so a change applies at once. */
  find(token: string, now = Date.now()): CurrentUser | null {
    const hash = hashToken(token);
    const row = this.#db
      .prepare<[string, number], Row>(
        `SELECT u.id, u.name, u.role, u.owner, s.created_at, s.last_seen_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?`,
      )
      .get(hash, now);
    if (!row) return null;
    if (now - row.last_seen_at > TOUCH_EVERY) {
      this.#db
        .prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?')
        .run(now, Math.min(now + IDLE_LIMIT, row.created_at + TOTAL_LIMIT), hash);
    }
    return { id: row.id, name: row.name, role: row.role, owner: row.owner === 1 };
  }

  end(token: string): void {
    this.#db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }

  endAll(userId: number): void {
    this.#db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }
}
