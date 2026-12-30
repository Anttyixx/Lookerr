import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { migrate, openDb, setSetting } from '../src/db.ts';
import { loadKey, Redactor, SecretBox } from '../src/secrets.ts';
import { IDLE_LIMIT, TOTAL_LIMIT } from '../src/sessions.ts';

const ORIGIN = 'http://lookerr.test';
const headers = { host: 'lookerr.test', origin: ORIGIN };

function start(env: NodeJS.ProcessEnv = {}) {
  const db = openDb(':memory:');
  const lines: string[] = [];
  const redactor = new Redactor();
  const config = { ...readConfig(env), webDir: '/nowhere' };
  const box = new SecretBox(Buffer.alloc(32, 7));
  const built = buildApp({ config, db, redactor, box, writeLog: (line) => lines.push(line) });
  const { app } = built;
  // Stand-ins for later features, one per level of access.
  app.register(async (api) => {
    api.get('/api/test/user', { config: { access: 'user' } }, async (req) => req.user);
    api.get('/api/test/admin', { config: { access: 'admin' } }, async () => ({ ok: true }));
    api.get('/api/test/setup', { config: { access: 'setup' } }, async () => ({ ok: true }));
    api.get('/api/test/crash', { config: { access: 'public' } }, async () => {
      throw new Error('failed with key super-secret-key');
    });
  });
  const addUser = (role: 'admin' | 'user', id: string) =>
    Number(
      db.prepare('INSERT INTO users (plex_id, name, role, created_at) VALUES (?, ?, ?, 0)').run(id, id, role)
        .lastInsertRowid,
    );
  const as = (token: string) => ({ ...headers, cookie: `lookerr_session=${token}` });
  const claim = (code: string, extra = {}) =>
    app.inject({ method: 'POST', url: '/api/setup/claim', headers: { ...headers, ...extra }, payload: { code } });
  return { ...built, db, lines, redactor, addUser, as, claim };
}

describe('roles', () => {
  test('each level of access is enforced by the server', async () => {
    const { app, sessions, addUser, as } = start();
    const user = as(sessions.create(addUser('user', 'jordan')));
    const admin = as(sessions.create(addUser('admin', 'sam')));
    const code = async (url: string, h: Record<string, string>) => (await app.inject({ url, headers: h })).statusCode;

    expect(await code('/api/test/user', headers)).toBe(401);
    expect(await code('/api/test/admin', headers)).toBe(401);
    expect(await code('/api/test/user', as('made-up'))).toBe(401);
    expect(await code('/api/test/user', user)).toBe(200);
    expect(await code('/api/test/admin', user)).toBe(403);
    expect(await code('/api/test/admin', admin)).toBe(200);
    expect(await code('/api/test/setup', admin)).toBe(403);
  });

  test('losing the admin role applies to the next request', async () => {
    const { app, db, sessions, addUser, as } = start();
    const id = addUser('admin', 'sam');
    const h = as(sessions.create(id));
    db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(id);
    expect((await app.inject({ url: '/api/test/admin', headers: h })).statusCode).toBe(403);
  });

  test('a route without declared access stops the server from starting', async () => {
    const { app } = start();
    app.register(async (api) => {
      api.get('/api/forgotten', async () => 'oops');
    });
    await expect(app.ready()).rejects.toThrow('does not declare its access');
  });
});

describe('setup code', () => {
  test('the right code opens setup in that browser only', async () => {
    const { app, setup, claim } = start();
    const typed = await claim(` ${setup.code.toLowerCase().replace('-', ' ')} `);
    expect(typed.statusCode).toBe(200);
    const cookie = typed.cookies[0];
    expect(cookie).toMatchObject({ name: 'lookerr_setup', httpOnly: true, sameSite: 'Lax' });
    const mine = { ...headers, cookie: `lookerr_setup=${cookie?.value}` };
    expect((await app.inject({ url: '/api/test/setup', headers: mine })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/state', headers: mine })).json().phase).toBe('setup');
    expect((await app.inject({ url: '/api/state', headers })).json().phase).toBe('claim');
  });

  test('five wrong tries make the visitor wait, even with the right code', async () => {
    const { setup, claim } = start();
    for (const left of [4, 3, 2, 1]) expect((await claim('WRONG')).json().triesLeft).toBe(left);
    expect((await claim('WRONG')).statusCode).toBe(429);
    expect((await claim(setup.code)).statusCode).toBe(429);
    // A made-up forwarding header must not get around the wait.
    expect((await claim(setup.code, { 'x-forwarded-for': '203.0.113.9' })).statusCode).toBe(429);
  });

  test('stops working once setup is finished', async () => {
    const { app, db, setup, claim } = start();
    const value = (await claim(setup.code)).cookies[0]?.value;
    setSetting(db, 'setup_finished', '1');
    expect((await claim(setup.code)).statusCode).toBe(409);
    const cookie = `lookerr_setup=${value}`;
    expect((await app.inject({ url: '/api/test/setup', headers: { ...headers, cookie } })).statusCode).toBe(403);
  });
});

describe('requests from other places', () => {
  test('changes need a matching origin', async () => {
    const { app, setup, claim } = start();
    expect((await claim(setup.code, { origin: 'https://evil.test' })).statusCode).toBe(403);
    expect((await claim(setup.code, { origin: 'null' })).statusCode).toBe(403);
    const noOrigin = await app.inject({
      method: 'POST',
      url: '/api/setup/claim',
      headers: { host: 'lookerr.test' },
      payload: { code: setup.code },
    });
    expect(noOrigin.statusCode).toBe(403);
    expect((await claim(setup.code)).statusCode).toBe(200);
  });

  test('PUBLIC_URL is accepted and marks cookies secure', async () => {
    const { setup, claim } = start({ PUBLIC_URL: 'https://media.test' });
    const done = await claim(setup.code, { origin: 'https://media.test' });
    expect(done.statusCode).toBe(200);
    expect(done.cookies[0]?.secure).toBe(true);
  });

  test('TRUST_PROXY=true is refused', () => {
    expect(() => readConfig({ TRUST_PROXY: 'true' })).toThrow('TRUST_PROXY');
  });
});

describe('sessions', () => {
  test('signing out ends the session on the server', async () => {
    const { app, sessions, addUser, as } = start();
    const h = as(sessions.create(addUser('user', 'riley')));
    expect((await app.inject({ method: 'POST', url: '/api/auth/sign-out', headers: h })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/test/user', headers: h })).statusCode).toBe(401);
  });

  test('expire when unused, and always after the total limit', () => {
    const { sessions, addUser } = start();
    const id = addUser('user', 'riley');
    const idle = sessions.create(id, 0);
    expect(sessions.find(idle, IDLE_LIMIT - 1)).not.toBeNull();
    const unused = sessions.create(id, 0);
    expect(sessions.find(unused, IDLE_LIMIT + 1)).toBeNull();
    const busy = sessions.create(id, 0);
    for (let t = 0; t < TOTAL_LIMIT; t += IDLE_LIMIT / 2) expect(sessions.find(busy, t)).not.toBeNull();
    expect(sessions.find(busy, TOTAL_LIMIT + 1)).toBeNull();
  });

  test('the database never holds a usable token', () => {
    const { db, sessions, addUser } = start();
    const token = sessions.create(addUser('user', 'riley'));
    expect(JSON.stringify(db.prepare('SELECT * FROM sessions').all())).not.toContain(token);
  });
});

describe('secrets', () => {
  test('are hidden from logs and error replies', async () => {
    const { app, lines, redactor } = start();
    redactor.add('super-secret-key');
    const reply = await app.inject({ url: '/api/test/crash?apikey=another-secret', headers });
    expect(reply.statusCode).toBe(500);
    expect(reply.body).not.toContain('secret');
    const log = lines.join('');
    expect(log).toContain('[hidden]');
    expect(log).not.toContain('super-secret-key');
    expect(log).not.toContain('another-secret');
  });

  test('open only with the same key and purpose', () => {
    const box = new SecretBox(Buffer.alloc(32, 1));
    const sealed = box.seal('api-key-123', 'sonarr');
    expect(sealed).not.toContain('api-key-123');
    expect(box.open(sealed, 'sonarr')).toBe('api-key-123');
    expect(() => box.open(sealed, 'radarr')).toThrow();
    expect(() => new SecretBox(Buffer.alloc(32, 2)).open(sealed, 'sonarr')).toThrow();
  });

  test('the key file is private and reused', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lookerr-'));
    const first = loadKey(dir, '');
    expect(loadKey(dir, '')).toEqual(first);
    expect(statSync(join(dir, 'secret.key')).mode & 0o777).toBe(0o600);
    expect(() => loadKey(dir, 'short')).toThrow('at least 32');
  });
});

describe('database', () => {
  test('refuses data from a newer version', () => {
    const db = openDb(':memory:');
    db.pragma('user_version = 999');
    expect(() => migrate(db)).toThrow('newer Lookerr');
  });

  test('allows only one owner, who must be an admin', () => {
    const { db } = start();
    const add = db.prepare('INSERT INTO users (plex_id, name, role, owner, created_at) VALUES (?, ?, ?, 1, 0)');
    expect(() => add.run('a', 'a', 'user')).toThrow();
    add.run('b', 'b', 'admin');
    expect(() => add.run('c', 'c', 'admin')).toThrow();
  });
});

test('every reply carries the security headers', async () => {
  const { app } = start();
  for (const url of ['/api/health', '/api/missing']) {
    const reply = await app.inject({ url, headers });
    expect(reply.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(reply.headers['x-content-type-options']).toBe('nosniff');
  }
});
