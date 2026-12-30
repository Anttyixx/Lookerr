import { randomUUID } from 'node:crypto';
import type { PlexServer } from '@lookerr/shared';
import { type Db, getSetting, setSetting } from './db.ts';
import { call, type Fetch, json, Unreachable } from './http.ts';

export interface PlexAccount {
  id: string;
  name: string;
}

/** Plex no longer accepts the token. */
export class PlexRefused extends Error {}

/**
 * Sign-in through Plex's own page, as described under "Authenticating with
 * Plex" at developer.plex.tv/pms. This uses the PIN flow with the long-lived
 * token. Plex also offers tokens that expire after 7 days. Its documentation
 * doesn't say how one install holds those for several people, so moving to them
 * waits until that has been tried with real accounts.
 */
export class Plex {
  #fetch: Fetch;
  #clientId: string;

  constructor(db: Db, fetcher: Fetch) {
    this.#fetch = fetcher;
    this.#clientId = getSetting(db, 'plex_client_id') ?? randomUUID();
    setSetting(db, 'plex_client_id', this.#clientId);
  }

  async #call(url: string, token?: string, method = 'GET') {
    const reply = await call(this.#fetch, url, {
      method,
      headers: {
        accept: 'application/json',
        'x-plex-product': 'Lookerr',
        'x-plex-client-identifier': this.#clientId,
        ...(token ? { 'x-plex-token': token } : {}),
      },
    });
    if (reply.status === 401) throw new PlexRefused('Plex refused the token');
    return reply;
  }

  async #json(url: string, token?: string, method?: string) {
    const reply = await this.#call(url, token, method);
    const body = reply.ok ? await json(reply) : null;
    // Anything unexpected counts as Plex having trouble, never as "no access".
    if (!body) throw new Unreachable(`Plex answered ${reply.status}`);
    return body;
  }

  async createPin(): Promise<{ id: number; code: string }> {
    const pin = (await this.#json('https://plex.tv/api/v2/pins?strong=true', undefined, 'POST')) as {
      id?: unknown;
      code?: unknown;
    };
    if (typeof pin.id !== 'number' || typeof pin.code !== 'string') throw new Unreachable('Unexpected reply from Plex');
    return { id: pin.id, code: pin.code };
  }

  signInUrl(code: string, returnTo: string): string {
    const query = new URLSearchParams({
      clientID: this.#clientId,
      code,
      forwardUrl: returnTo,
      'context[device][product]': 'Lookerr',
    });
    return `https://app.plex.tv/auth#?${query.toString().replaceAll('+', '%20')}`;
  }

  /** The person's token once they have signed in, otherwise null. */
  async claimPin(id: number): Promise<string | null> {
    const reply = await this.#call(`https://plex.tv/api/v2/pins/${id}`);
    if (reply.status === 404) return null;
    const body = reply.ok ? ((await json(reply)) as { authToken?: unknown } | null) : null;
    if (!body) throw new Unreachable(`Plex answered ${reply.status}`);
    return typeof body.authToken === 'string' && body.authToken ? body.authToken : null;
  }

  async account(token: string): Promise<PlexAccount> {
    const user = (await this.#json('https://plex.tv/api/v2/user', token)) as Record<string, unknown>;
    if (typeof user.id !== 'number' && typeof user.id !== 'string') throw new Unreachable('Unexpected reply from Plex');
    const name = [user.friendlyName, user.username, user.title].find((x) => typeof x === 'string' && x.trim());
    return { id: String(user.id), name: typeof name === 'string' ? name.trim() : 'Plex user' };
  }

  async servers(token: string): Promise<PlexServer[]> {
    const url = 'https://clients.plex.tv/api/v2/resources?includeHttps=1&includeRelay=1&includeIPv6=1';
    const list = await this.#json(url, token);
    if (!Array.isArray(list)) throw new Unreachable('Unexpected reply from Plex');
    return (list as Record<string, unknown>[])
      .filter((x) => String(x.provides).split(',').includes('server') && typeof x.clientIdentifier === 'string')
      .map((x) => ({
        id: String(x.clientIdentifier),
        name: String(x.name || 'Plex server'),
        owned: x.owned === true || x.owned === 1 || x.owned === '1',
      }));
  }
}
