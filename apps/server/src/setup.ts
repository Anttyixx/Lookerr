import { randomInt, timingSafeEqual } from 'node:crypto';
import { type Db, getSetting } from './db.ts';
import { hashToken, newToken } from './sessions.ts';

/** No 0, O, 1, I or L, which are easy to mix up when copying by hand. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const GRANT_LASTS = 3_600_000;

/**
 * Proves that whoever is setting up a new install can read its log.
 * Kept in memory only: every start before setup is finished makes a new code.
 */
export class Setup {
  #db: Db;
  #grants = new Map<string, number>();
  readonly code: string;

  constructor(db: Db) {
    this.#db = db;
    const raw = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    this.code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
  }

  get finished(): boolean {
    return getSetting(this.#db, 'setup_finished') === '1';
  }

  /** Returns a token for this browser when the code is right. */
  claim(code: string, now = Date.now()): string | null {
    const tidy = (text: string) => hashToken(text.toUpperCase().replace(/[^A-Z0-9]/g, ''));
    if (this.finished || !timingSafeEqual(Buffer.from(tidy(code)), Buffer.from(tidy(this.code)))) return null;
    const token = newToken();
    this.#grants.set(hashToken(token), now + GRANT_LASTS);
    return token;
  }

  allows(token: string | undefined, now = Date.now()): boolean {
    return !this.finished && !!token && (this.#grants.get(hashToken(token)) ?? 0) > now;
  }
}
