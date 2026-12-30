import {
  type Connection,
  type ConnectionInput,
  SERVICE_NAMES,
  SERVICES,
  type ServiceId,
  type ServiceStatus,
  type TestResult,
} from '@lookerr/shared';
import { type Credentials, testService } from './connectors/test.ts';
import type { Db } from './db.ts';
import type { Fetch } from './http.ts';
import type { Redactor, SecretBox } from './secrets.ts';

interface Row {
  service: ServiceId;
  url: string;
  credentials: string;
}

const STATUS_LASTS = 60_000;

const fail = (message: string): TestResult => ({ ok: false, message });

export class Connections {
  #db: Db;
  #box: SecretBox;
  #redactor: Redactor;
  #fetch: Fetch;
  #status = new Map<ServiceId, { at: number; keep: boolean; result: Promise<TestResult> }>();

  constructor(deps: { db: Db; box: SecretBox; redactor: Redactor; fetch: Fetch }) {
    this.#db = deps.db;
    this.#box = deps.box;
    this.#redactor = deps.redactor;
    this.#fetch = deps.fetch;
    // Known from the start, so they are hidden from the first log line on.
    for (const service of SERVICES) this.get(service);
  }

  #row(service: ServiceId) {
    return this.#db.prepare<[string], Row>('SELECT * FROM connections WHERE service = ?').get(service);
  }

  /** For the back end only. */
  get(service: ServiceId): { url: string; credentials: Credentials } | null {
    const row = this.#row(service);
    if (!row) return null;
    try {
      const credentials = JSON.parse(this.#box.open(row.credentials, `connection:${service}`)) as Credentials;
      this.#hide(credentials);
      return { url: row.url, credentials };
    } catch {
      return null;
    }
  }

  unreadable(): string[] {
    return SERVICES.filter((service) => this.#row(service) && !this.get(service)).map((x) => SERVICE_NAMES[x]);
  }

  /** The apps that have been set up. */
  services(): ServiceId[] {
    return SERVICES.filter((service) => this.#row(service));
  }

  remove(service: ServiceId): void {
    this.#db.prepare('DELETE FROM connections WHERE service = ?').run(service);
    this.#status.delete(service);
  }

  /** Whether each app is answering. Checked at most once a minute. */
  async status(now = Date.now()): Promise<ServiceStatus> {
    const found = await Promise.all(
      this.services().map(async (service) => [service, await this.#checkSaved(service, now)] as const),
    );
    return Object.fromEntries(found);
  }

  /** The next check asks every app again. */
  forgetStatus(): void {
    this.#status.clear();
  }

  #checkSaved(service: ServiceId, now: number): Promise<TestResult> {
    const last = this.#status.get(service);
    if (last && (last.keep || now - last.at < STATUS_LASTS)) return last.result;
    const saved = this.get(service);
    const entry = {
      at: now,
      keep: false,
      result: saved
        ? testService(this.#fetch, service, saved.url, saved.credentials)
        : Promise.resolve(fail('Lookerr’s encryption key has changed. Enter the credentials again.')),
    };
    this.#status.set(service, entry);
    // Trying a refused sign-in over and over can get Lookerr blocked,
    // so that answer stands until the connection is saved again.
    entry.result.then(
      (result) => {
        entry.keep = result.reason === 'refused';
      },
      () => this.#status.delete(service),
    );
    return entry.result;
  }

  /** Safe to send to an admin's browser. */
  list(): Connection[] {
    return SERVICES.map((service) => {
      const row = this.#row(service);
      const saved = this.get(service);
      const login = saved?.credentials;
      return {
        service,
        saved: !!row,
        url: row?.url ?? '',
        method: login?.method ?? 'key',
        username: login?.method === 'password' ? login.username : '',
      };
    });
  }

  async test(service: ServiceId, input: ConnectionInput): Promise<TestResult> {
    return (await this.#check(service, input)).result;
  }

  /** Tests first and only keeps a connection that works. */
  async save(service: ServiceId, input: ConnectionInput): Promise<TestResult> {
    const { result, url, credentials } = await this.#check(service, input);
    if (!result.ok || !url || !credentials) return result;
    this.#db
      .prepare(
        `INSERT INTO connections (service, url, credentials, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (service) DO UPDATE SET url = excluded.url, credentials = excluded.credentials,
           updated_at = excluded.updated_at`,
      )
      .run(service, url, this.#box.seal(JSON.stringify(credentials), `connection:${service}`), Date.now());
    this.#status.set(service, { at: Date.now(), keep: false, result: Promise.resolve(result) });
    return result;
  }

  async #check(
    service: ServiceId,
    input: ConnectionInput,
  ): Promise<{ result: TestResult; url?: string; credentials?: Credentials }> {
    const url = tidyUrl(input.url);
    if (!url) return { result: fail('Enter the full address, starting with http:// or https://.') };
    if (service !== 'qbittorrent' && input.method !== 'key') return { result: fail('This app needs an API key.') };

    const saved = this.get(service);
    // A saved key only goes to the address it was saved for.
    const reuse = saved && new URL(saved.url).origin === new URL(url).origin ? saved.credentials : null;
    let credentials: Credentials;
    if (input.method === 'key') {
      const apiKey = input.apiKey?.trim() || (reuse?.method === 'key' ? reuse.apiKey : '');
      if (!apiKey) return { result: fail(saved ? 'Enter the API key again.' : 'Enter the API key.') };
      if (!/^[\x21-\x7e]+$/.test(apiKey)) return { result: fail('That API key has characters a key can’t contain.') };
      credentials = { method: 'key', apiKey };
    } else {
      const username = input.username?.trim() ?? '';
      const same = reuse?.method === 'password' && reuse.username === username;
      const password = input.password || (same ? reuse.password : '');
      if (!username || !password) return { result: fail('Enter the username and password.') };
      credentials = { method: 'password', username, password };
    }
    this.#hide(credentials);
    return { result: await testService(this.#fetch, service, url, credentials), url, credentials };
  }

  #hide(credentials: Credentials) {
    this.#redactor.add(credentials.method === 'key' ? credentials.apiKey : credentials.password);
  }
}

/** Keeps a path, for apps that run under one, and drops everything after it. */
export function tidyUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!URL.canParse(trimmed)) return null;
  const url = new URL(trimmed);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}
