import { type ConnectionInput, isHomeAddress, pagesFor } from '@lookerr/shared';
import { describe, expect, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { openDb } from '../src/db.ts';
import { Redactor, SecretBox } from '../src/secrets.ts';
import { GRACE } from '../src/users.ts';
import { fakeWorld, KEY } from './fakes.ts';

const HOUR = 3_600_000;
const quiet = { info: () => {}, warn: () => {} };

function start() {
  const world = fakeWorld();
  const lines: string[] = [];
  const replies: string[] = [];
  const db = openDb(':memory:');
  const built = buildApp({
    config: { ...readConfig({}), webDir: '/nowhere' },
    db,
    redactor: new Redactor(),
    box: new SecretBox(Buffer.alloc(32, 7)),
    fetch: world.fetch,
    writeLog: (line) => lines.push(line),
  });

  /** A browser that keeps its own cookies. */
  function browser() {
    const jar = new Map<string, string>();
    return async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => {
      const reply = await built.app.inject({
        method,
        url,
        headers: {
          host: 'lookerr.test',
          origin: 'http://lookerr.test',
          cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
        },
        ...(payload ? { payload } : {}),
      });
      for (const c of reply.cookies) c.value ? jar.set(c.name, c.value) : jar.delete(c.name);
      replies.push(reply.body);
      return { status: reply.statusCode, body: reply.json() };
    };
  }

  const signIn = async (send: ReturnType<typeof browser>, as: string | null) => {
    world.signsIn = as;
    await send('POST', '/api/auth/plex/start');
    return send('POST', '/api/auth/plex/finish');
  };
  const setUp = async () => {
    const send = browser();
    await send('POST', '/api/setup/claim', { code: built.setup.code });
    await signIn(send, 'token-alex');
    await send('POST', '/api/setup/server', { id: 'server-living' });
    await send('POST', '/api/setup/finish');
    return send;
  };
  return { ...built, db, world, lines, replies, browser, signIn, setUp };
}

describe('first-run setup', () => {
  test('goes from code to Plex to server to services', async () => {
    const { setup, browser, signIn } = start();
    const send = browser();
    const state = async () => (await send('GET', '/api/state')).body;

    expect(await state()).toEqual({ phase: 'claim', step: null, user: null, services: [] });
    await send('POST', '/api/setup/claim', { code: setup.code });
    expect((await state()).step).toBe('plex');
    expect((await signIn(send, 'token-alex')).body).toEqual({ next: 'choose_server' });
    expect((await state()).step).toBe('server');
    expect((await send('GET', '/api/setup/servers')).body).toEqual([
      { id: 'server-living', name: 'Living Room', owned: true },
      { id: 'server-riley', name: 'Riley’s Plex', owned: false },
    ]);
    expect((await send('POST', '/api/setup/server', { id: 'server-riley' })).status).toBe(403);
    expect((await send('POST', '/api/setup/server', { id: 'server-living' })).status).toBe(200);
    expect(await state()).toMatchObject({ step: 'services', user: { name: 'Alex', role: 'admin', owner: true } });
    expect((await send('POST', '/api/setup/finish')).status).toBe(200);
    expect((await state()).phase).toBe('ready');
  });

  test('Plex sign-in is closed to anyone without the setup code', async () => {
    const { browser } = start();
    expect((await browser()('POST', '/api/auth/plex/start')).status).toBe(403);
    expect((await browser()('POST', '/api/auth/plex/finish')).status).toBe(403);
  });

  test('sends people to Plex with a way back to the address they used', async () => {
    const { setup, browser } = start();
    const send = browser();
    await send('POST', '/api/setup/claim', { code: setup.code });
    const { url } = (await send('POST', '/api/auth/plex/start')).body;
    expect(url).toMatch(/^https:\/\/app\.plex\.tv\/auth#\?/);
    const query = new URLSearchParams(url.split('#?')[1]);
    expect(query.get('forwardUrl')).toBe('http://lookerr.test/auth/return');
    expect(query.get('code')).toBe('pin-code');
  });
});

describe('signing in', () => {
  test('someone with access becomes a user, not an admin', async () => {
    const { browser, setUp, signIn } = start();
    await setUp();
    const send = browser();
    expect((await signIn(send, 'token-jordan')).body).toEqual({ next: 'home' });
    expect((await send('GET', '/api/state')).body.user).toMatchObject({ name: 'Jordan', role: 'user', owner: false });
    expect((await send('GET', '/api/connections')).status).toBe(403);
    expect((await send('POST', '/api/setup/finish')).status).toBe(403);
  });

  test('someone without access is told so and not signed in', async () => {
    const { browser, setUp, signIn, db } = start();
    await setUp();
    const send = browser();
    expect(await signIn(send, 'token-stranger')).toMatchObject({
      status: 403,
      body: { error: 'no_access', name: 'stranger_k' },
    });
    expect((await send('GET', '/api/state')).body.user).toBeNull();
    expect(db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({ n: 1 });
  });

  test('an unfinished sign-in can be finished later, but only once', async () => {
    const { browser, setUp, signIn, world } = start();
    await setUp();
    const send = browser();
    expect((await signIn(send, null)).body.error).toBe('not_finished');
    world.signsIn = 'token-jordan';
    // Another browser can't pick up this sign-in.
    expect((await browser()('POST', '/api/auth/plex/finish')).body.error).toBe('not_finished');
    expect((await send('POST', '/api/auth/plex/finish')).status).toBe(200);
    expect((await send('POST', '/api/auth/plex/finish')).body.error).toBe('not_finished');
  });

  test('Plex being down is reported as that', async () => {
    const { browser, setUp, world } = start();
    await setUp();
    world.plexDown = true;
    expect((await browser()('POST', '/api/auth/plex/start')).body.error).toBe('plex_down');
  });

  test('signing in again keeps the role an admin gave', async () => {
    const { browser, setUp, signIn, db } = start();
    await setUp();
    await signIn(browser(), 'token-jordan');
    db.prepare("UPDATE users SET role = 'admin' WHERE name = 'Jordan'").run();
    const send = browser();
    await signIn(send, 'token-jordan');
    expect((await send('GET', '/api/state')).body.user.role).toBe('admin');
  });
});

describe('checking access again', () => {
  async function withJordan() {
    const all = start();
    const owner = await all.setUp();
    const jordan = all.browser();
    await all.signIn(jordan, 'token-jordan');
    const signedIn = async (send: typeof jordan) => !!(await send('GET', '/api/state')).body.user;
    return { ...all, owner, jordan, signedIn };
  }

  test('losing access in Plex signs that person out', async () => {
    const { world, users, jordan, owner, signedIn } = await withJordan();
    await users.recheckAccess(quiet, Date.now() + 7 * HOUR);
    expect(await signedIn(jordan)).toBe(true);
    const account = world.accounts['token-jordan'];
    if (account) account.servers = [];
    await users.recheckAccess(quiet, Date.now() + 14 * HOUR);
    expect(await signedIn(jordan)).toBe(false);
    expect(await signedIn(owner)).toBe(true);
  });

  test('a token Plex no longer accepts signs that person out', async () => {
    const { world, users, jordan, signedIn } = await withJordan();
    world.refused.add('token-jordan');
    await users.recheckAccess(quiet, Date.now() + 7 * HOUR);
    expect(await signedIn(jordan)).toBe(false);
  });

  test('Plex being down signs nobody out until the grace period ends', async () => {
    const { world, users, jordan, signedIn } = await withJordan();
    world.plexDown = true;
    await users.recheckAccess(quiet, Date.now() + GRACE - HOUR);
    expect(await signedIn(jordan)).toBe(true);
    await users.recheckAccess(quiet, Date.now() + GRACE + HOUR);
    expect(await signedIn(jordan)).toBe(false);
  });

  test('the owner is not locked out when Plex stops listing the server', async () => {
    const { world, users, owner, signedIn } = await withJordan();
    const account = world.accounts['token-alex'];
    if (account) account.servers = [];
    await users.recheckAccess(quiet, Date.now() + 7 * HOUR);
    expect(await signedIn(owner)).toBe(true);
  });
});

describe('connections', () => {
  const key = (url: string, apiKey = KEY): ConnectionInput => ({ url, method: 'key', apiKey });
  const password = (url: string, pass: string, username = 'admin'): ConnectionInput => ({
    url,
    method: 'password',
    username,
    password: pass,
  });

  test.each([
    ['seerr', key('http://seerr.test'), true, 'Connected to Seerr 3.2.0.'],
    ['radarr', key('http://radarr.test/'), true, 'Connected to Radarr'],
    ['sonarr', key(' http://sonarr.test '), true, 'Connected to Sonarr'],
    ['lidarr', key('http://lidarr.test'), true, 'Connected to Lidarr'],
    ['qbittorrent', key('http://qbit-new.test'), true, 'Connected to qBittorrent 5.2.1.'],
    ['qbittorrent', password('http://qbit-new.test', 'right-password'), true, '5.2.1'],
    ['qbittorrent', password('http://qbit-old.test', 'right-password'), true, '4.6.7'],
    ['seerr', key('http://seerr.test', 'wrong-key'), false, 'refused that key'],
    ['sonarr', key('http://sonarr.test', 'wrong-key'), false, 'refused that key'],
    ['sonarr', key('http://radarr.test'), false, 'belongs to Radarr, not Sonarr'],
    ['lidarr', key('http://radarr.test'), false, 'isn’t Lidarr'],
    ['seerr', key('http://website.test'), false, 'isn’t Seerr'],
    ['radarr', key('http://website.test'), false, 'isn’t Radarr'],
    ['radarr', key('http://redirects.test'), false, 'isn’t Radarr'],
    ['qbittorrent', key('http://website.test'), false, 'isn’t qBittorrent'],
    ['radarr', key('http://nowhere.test'), false, 'Nothing answered'],
    ['radarr', key('http://localhost:7878'), false, 'In Docker'],
    ['radarr', key('radarr.test:7878'), false, 'Enter the full address'],
    ['radarr', key('file:///etc/passwd'), false, 'Enter the full address'],
    ['radarr', key('http://radarr.test', ''), false, 'Enter the API key'],
    ['qbittorrent', key('http://qbit-old.test'), false, '5.2 or newer'],
    ['qbittorrent', password('http://qbit-new.test', 'wrong'), false, 'refused that username or password'],
    ['qbittorrent', password('http://qbit-old.test', 'wrong'), false, 'refused that username or password'],
    ['qbittorrent', password('http://qbit-new.test', 'wrong', 'blocked'), false, 'blocked Lookerr'],
  ])('%s %j', async (service, input, ok, message) => {
    const send = await start().setUp();
    const { body } = await send('POST', `/api/connections/${service}/test`, input);
    expect(body.message).toContain(message);
    expect(body.ok).toBe(ok);
  });

  test('only a working connection is saved', async () => {
    const { setUp } = start();
    const send = await setUp();
    const sonarr = async () =>
      (await send('GET', '/api/connections')).body.find((x: { service: string }) => x.service === 'sonarr');
    await send('PUT', '/api/connections/sonarr', key('http://sonarr.test', 'wrong-key'));
    expect(await sonarr()).toMatchObject({ saved: false, url: '' });
    await send('PUT', '/api/connections/sonarr', key('http://sonarr.test'));
    expect(await sonarr()).toMatchObject({ saved: true, url: 'http://sonarr.test' });
  });

  test('a saved key is reused, but never sent to a different address', async () => {
    const { setUp, world } = start();
    const send = await setUp();
    await send('PUT', '/api/connections/sonarr', key('http://sonarr.test'));
    expect((await send('POST', '/api/connections/sonarr/test', key('http://sonarr.test', ''))).body.ok).toBe(true);
    world.calls.length = 0;
    expect((await send('POST', '/api/connections/sonarr/test', key('http://website.test', ''))).body).toEqual({
      ok: false,
      message: 'Enter the API key again.',
    });
    expect(world.calls).toEqual([]);
  });

  test('an unknown service is refused', async () => {
    const send = await start().setUp();
    expect((await send('POST', '/api/connections/nope/test', key('http://radarr.test'))).status).toBe(400);
  });
});

describe('people', () => {
  async function withJordan() {
    const all = start();
    const owner = await all.setUp();
    const jordan = all.browser();
    await all.signIn(jordan, 'token-jordan');
    return { ...all, owner, jordan };
  }

  test('an admin can make someone else an admin, at once', async () => {
    const { owner, jordan } = await withJordan();
    expect((await owner('GET', '/api/people')).body).toEqual({
      server: 'Living Room',
      people: [
        { id: 1, name: 'Alex', role: 'admin', owner: true, signedIn: true },
        { id: 2, name: 'Jordan', role: 'user', owner: false, signedIn: true },
      ],
    });
    expect((await jordan('GET', '/api/people')).status).toBe(403);
    expect((await owner('PUT', '/api/people/2/role', { role: 'admin' })).status).toBe(200);
    expect((await jordan('GET', '/api/people')).status).toBe(200);
  });

  test('nobody can raise themselves, and the owner stays an admin', async () => {
    const { owner, jordan } = await withJordan();
    expect((await jordan('PUT', '/api/people/2/role', { role: 'admin' })).status).toBe(403);
    await owner('PUT', '/api/people/2/role', { role: 'admin' });
    expect((await jordan('PUT', '/api/people/1/role', { role: 'user' })).body.error).toBe('fixed_role');
    expect((await jordan('PUT', '/api/people/2/role', { role: 'user' })).body.error).toBe('own_role');
    expect((await owner('PUT', '/api/people/99/role', { role: 'user' })).status).toBe(403);
    expect((await owner('PUT', '/api/people/2/role', { role: 'owner' })).status).toBe(400);
  });
});

describe('connection status', () => {
  const sonarr = { url: 'http://sonarr.test', method: 'key', apiKey: KEY };

  test('one app being offline leaves the others working', async () => {
    const { setUp, world, connections } = start();
    const send = await setUp();
    await send('PUT', '/api/connections/sonarr', sonarr);
    await send('PUT', '/api/connections/radarr', { ...sonarr, url: 'http://radarr.test' });
    world.offline.add('radarr.test');
    const later = await connections.status(Date.now() + HOUR);
    expect(later.sonarr?.ok).toBe(true);
    expect(later.radarr).toMatchObject({ ok: false, reason: 'offline' });
    expect((await send('GET', '/api/state')).body.services).toEqual(['radarr', 'sonarr']);
    world.offline.clear();
    expect((await connections.status(Date.now() + 2 * HOUR)).radarr?.ok).toBe(true);
  });

  test('a refused sign-in is not tried again until it is saved again', async () => {
    const { setUp, world, connections } = start();
    const send = await setUp();
    const qbit = { url: 'http://qbit-new.test', method: 'password', username: 'admin', password: 'right-password' };
    await send('PUT', '/api/connections/qbittorrent', qbit);
    world.qbitPassword = 'changed-password';
    expect((await connections.status(Date.now() + HOUR)).qbittorrent?.reason).toBe('refused');
    world.calls.length = 0;
    await connections.status(Date.now() + 5 * HOUR);
    expect(world.calls).toEqual([]);
    await send('PUT', '/api/connections/qbittorrent', { ...qbit, password: 'changed-password' });
    expect((await connections.status()).qbittorrent?.ok).toBe(true);
  });

  test('disconnecting forgets the credentials', async () => {
    const { setUp, db, browser, signIn } = start();
    const send = await setUp();
    await send('PUT', '/api/connections/sonarr', sonarr);
    const user = browser();
    await signIn(user, 'token-jordan');
    expect((await user('DELETE', '/api/connections/sonarr')).status).toBe(403);
    expect((await send('DELETE', '/api/connections/sonarr')).status).toBe(200);
    expect(db.prepare('SELECT * FROM connections').all()).toEqual([]);
  });
});

test('pages follow the role and the connected apps', () => {
  expect(pagesFor('admin', [])).toEqual(['settings']);
  expect(pagesFor('admin', ['seerr'])).toEqual(['discover', 'requests', 'settings']);
  expect(pagesFor('admin', ['sonarr'])).toEqual(['queue', 'problems', 'settings']);
  expect(pagesFor('user', ['seerr', 'sonarr'])).toEqual(['discover', 'requests', 'settings']);
});

test('home addresses are told apart from internet ones', () => {
  for (const home of [
    'localhost',
    'tower',
    'nas.local',
    '192.168.1.5',
    '10.0.0.2',
    '172.20.0.3',
    '100.100.1.1',
    '[::1]',
    '[fd12::1]',
  ]) {
    expect([home, isHomeAddress(home)]).toEqual([home, true]);
  }
  for (const away of [
    'lookerr.example.com',
    '203.0.113.7',
    '172.32.0.1',
    '100.128.0.1',
    '[2001:db8::1]',
    '10.example.com',
  ]) {
    expect([away, isHomeAddress(away)]).toEqual([away, false]);
  }
});

test('no key, password or Plex token ever reaches a browser, the log or the database in the clear', async () => {
  const { setUp, browser, signIn, world, users, db, lines, replies } = start();
  const send = await setUp();
  await send('PUT', '/api/connections/sonarr', { url: 'http://sonarr.test', method: 'key', apiKey: KEY });
  await send('PUT', '/api/connections/qbittorrent', {
    url: 'http://qbit-new.test',
    method: 'password',
    username: 'admin',
    password: 'right-password',
  });
  await send('GET', '/api/connections');
  await signIn(browser(), 'token-jordan');
  world.plexDown = true;
  await users.recheckAccess(quiet, Date.now() + 7 * HOUR);

  const stored = ['users', 'connections', 'settings', 'sessions'].map((t) => db.prepare(`SELECT * FROM ${t}`).all());
  for (const place of [replies.join(), lines.join(), JSON.stringify(stored)]) {
    expect(place.length).toBeGreaterThan(100);
    for (const secret of [KEY, 'right-password', 'token-alex', 'token-jordan']) expect(place).not.toContain(secret);
  }
});
