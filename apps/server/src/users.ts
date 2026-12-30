import type { People, Person, Role } from '@lookerr/shared';
import { type Db, getSetting, setSetting } from './db.ts';
import { type Plex, type PlexAccount, PlexRefused } from './plex.ts';
import type { Redactor, SecretBox } from './secrets.ts';
import type { Sessions } from './sessions.ts';
import type { PendingOwner } from './setup.ts';

const HOUR = 3_600_000;
const RECHECK_AFTER = 6 * HOUR;
/** How long people stay signed in while Plex can't confirm their access. */
export const GRACE = 7 * 24 * HOUR;

interface Log {
  info(message: string): void;
  warn(message: string): void;
}

interface Row {
  id: number;
  plex_id: string;
  owner: 0 | 1;
  plex_token: string | null;
  access_checked_at: number;
}

export class Users {
  #db: Db;
  #box: SecretBox;
  #redactor: Redactor;
  #plex: Plex;
  #sessions: Sessions;

  constructor(deps: { db: Db; box: SecretBox; redactor: Redactor; plex: Plex; sessions: Sessions }) {
    this.#db = deps.db;
    this.#box = deps.box;
    this.#redactor = deps.redactor;
    this.#plex = deps.plex;
    this.#sessions = deps.sessions;
  }

  hasOwner(): boolean {
    return !!this.#db.prepare('SELECT 1 FROM users WHERE owner = 1').get();
  }

  list(now = Date.now()): People {
    const rows = this.#db
      .prepare<[number], Omit<Person, 'owner' | 'signedIn'> & { owner: number; signedIn: number }>(
        `SELECT id, name, role, owner,
           EXISTS (SELECT 1 FROM sessions WHERE user_id = users.id AND expires_at > ?) AS signedIn
         FROM users ORDER BY owner DESC, role, name COLLATE NOCASE`,
      )
      .all(now);
    return {
      server: getSetting(this.#db, 'plex_server_name') ?? 'your server',
      people: rows.map((row) => ({ ...row, owner: row.owner === 1, signedIn: row.signedIn === 1 })),
    };
  }

  /** The owner always stays an admin. Returns false when nothing changed. */
  setRole(id: number, role: Role): boolean {
    return this.#db.prepare('UPDATE users SET role = ? WHERE id = ? AND owner = 0').run(role, id).changes > 0;
  }

  /** Setup only: records the server and makes its owner the first admin. */
  createOwner({ account, token }: PendingOwner, server: { id: string; name: string }, now = Date.now()): number {
    return this.#db.transaction(() => {
      // Going back and picking again during setup starts over.
      this.#db.prepare('DELETE FROM users').run();
      setSetting(this.#db, 'plex_server_id', server.id);
      setSetting(this.#db, 'plex_server_name', server.name);
      return Number(
        this.#db
          .prepare(
            `INSERT INTO users (plex_id, name, role, owner, created_at, plex_token, access_checked_at)
             VALUES (?, ?, 'admin', 1, ?, ?, ?)`,
          )
          .run(account.id, account.name, now, this.#seal(token, account.id), now).lastInsertRowid,
      );
    })();
  }

  /** Returns the user's ID, or null when the account can't see the server. */
  async admit(account: PlexAccount, token: string, now = Date.now()): Promise<number | null> {
    const known = this.#db
      .prepare<[string], { id: number; owner: 0 | 1 }>('SELECT id, owner FROM users WHERE plex_id = ?')
      .get(account.id);
    if (!known?.owner && !(await this.#canSeeServer(token))) {
      if (known) this.#sessions.endAll(known.id);
      return null;
    }
    const row = this.#db
      .prepare<[string, string, number, string, number], { id: number }>(
        `INSERT INTO users (plex_id, name, role, created_at, plex_token, access_checked_at)
         VALUES (?, ?, 'user', ?, ?, ?)
         ON CONFLICT (plex_id) DO UPDATE SET name = excluded.name, plex_token = excluded.plex_token,
           access_checked_at = excluded.access_checked_at
         RETURNING id`,
      )
      .get(account.id, account.name, now, this.#seal(token, account.id), now);
    return row?.id ?? null;
  }

  /** Signs out anyone who lost access in Plex. Runs every hour. */
  async recheckAccess(log: Log, now = Date.now()): Promise<void> {
    const due = this.#db
      .prepare<[number, number], Row>(
        `SELECT id, plex_id, owner, plex_token, access_checked_at FROM users
         WHERE access_checked_at < ? AND id IN (SELECT user_id FROM sessions WHERE expires_at > ?)`,
      )
      .all(now - RECHECK_AFTER, now);
    for (const user of due) {
      const answer = await this.#stillAllowed(user);
      if (answer === 'yes') {
        this.#db.prepare('UPDATE users SET access_checked_at = ? WHERE id = ?').run(now, user.id);
      } else if (answer === 'no') {
        this.#sessions.endAll(user.id);
        log.info(`Signed out user ${user.id}: no longer has access in Plex`);
      } else if (now - user.access_checked_at > GRACE) {
        this.#sessions.endAll(user.id);
        log.warn(`Signed out user ${user.id}: Plex could not confirm access for too long`);
      }
    }
  }

  async #stillAllowed(user: Row): Promise<'yes' | 'no' | 'unknown'> {
    let token: string;
    try {
      token = this.#box.open(user.plex_token ?? '', `plex:${user.plex_id}`);
    } catch {
      return 'no';
    }
    this.#redactor.add(token);
    try {
      // The owner only has to prove the token still works, so that a server
      // missing from Plex's list can't lock them out.
      if (user.owner) return (await this.#plex.account(token)).id === user.plex_id ? 'yes' : 'no';
      return (await this.#canSeeServer(token)) ? 'yes' : 'no';
    } catch (error) {
      return error instanceof PlexRefused ? 'no' : 'unknown';
    }
  }

  async #canSeeServer(token: string): Promise<boolean> {
    const wanted = getSetting(this.#db, 'plex_server_id');
    return !!wanted && (await this.#plex.servers(token)).some((server) => server.id === wanted);
  }

  #seal(token: string, plexId: string): string {
    this.#redactor.add(token);
    return this.#box.seal(token, `plex:${plexId}`);
  }
}
