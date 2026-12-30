import { randomInt, timingSafeEqual } from 'node:crypto';
import type { PlexServer } from '@lookerr/shared';
import { type Db, getSetting } from './db.ts';
import type { PlexAccount } from './plex.ts';
import { hashToken, newToken } from './sessions.ts';

/** No 0, O, 1, I or L, which are easy to mix up when copying by hand. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const GRANT_LASTS = 3_600_000;

/** A Plex account that signed in during setup and still has to choose a server. */
export interface PendingOwner {
  token: string;
  account: PlexAccount;
  servers: PlexServer[];
}

/**
 * Proves that whoever is setting up a new install can read its log.
 * Kept in memory only: every start before setup is finished makes a new code.
 */
export class Setup {
  #db: Db;
  #grants = new Map<string, { until: number; owner?: PendingOwner }>();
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
    this.#grants.set(hashToken(token), { until: now + GRANT_LASTS });
    return token;
  }

  #grant(token: string | undefined, now = Date.now()) {
    const grant = !this.finished && token ? this.#grants.get(hashToken(token)) : undefined;
    return grant && grant.until > now ? grant : undefined;
  }

  allows(token: string | undefined): boolean {
    return !!this.#grant(token);
  }

  pendingOwner(token: string | undefined): PendingOwner | undefined {
    return this.#grant(token)?.owner;
  }

  setPendingOwner(token: string | undefined, owner: PendingOwner | undefined): void {
    const grant = this.#grant(token);
    if (grant) grant.owner = owner;
  }
}
