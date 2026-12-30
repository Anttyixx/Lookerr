import { SERVICE_NAMES, type ServiceId, type TestResult } from '@lookerr/shared';
import { call, type Fetch, json, Unreachable } from '../http.ts';

export type Credentials =
  { method: 'key'; apiKey: string } | { method: 'password'; username: string; password: string };

const good = (service: ServiceId, version: unknown): TestResult => ({
  ok: true,
  message: `Connected to ${SERVICE_NAMES[service]}${typeof version === 'string' && version ? ` ${version.replace(/^v/, '')}` : ''}.`,
});
const bad = (message: string, reason?: TestResult['reason']): TestResult => ({
  ok: false,
  message,
  ...(reason ? { reason } : {}),
});

/** Checks an address and its credentials. Only reads, and never retries. */
export async function testService(
  fetcher: Fetch,
  service: ServiceId,
  url: string,
  credentials: Credentials,
): Promise<TestResult> {
  const name = SERVICE_NAMES[service];
  try {
    if (service === 'qbittorrent') return await testQbittorrent(fetcher, url, credentials);
    if (credentials.method !== 'key') return bad(`${name} needs an API key.`);
    if (service === 'seerr') return await testSeerr(fetcher, url, credentials.apiKey);
    return await testArr(fetcher, service, url, credentials.apiKey);
  } catch (error) {
    if (!(error instanceof Unreachable)) throw error;
    return bad(
      `Nothing answered at that address. Check that ${name} is running and that this server can reach it.` +
        (/^https?:\/\/(localhost|127\.|\[::1\])/.test(url)
          ? ' In Docker, “localhost” means Lookerr’s own container, so use the server’s address instead.'
          : ''),
      'offline',
    );
  }
}

const notThis = (name: string) =>
  bad(`Something answered, but it isn’t ${name}. Check the port number, and the path if you use one.`);
const refusedKey = (name: string) =>
  bad(`${name} refused that key. Check that you copied all of it, and that the address is ${name}’s.`, 'refused');

async function testArr(fetcher: Fetch, service: ServiceId, url: string, apiKey: string): Promise<TestResult> {
  const name = SERVICE_NAMES[service];
  const api = service === 'lidarr' ? 'v1' : 'v3';
  const reply = await call(fetcher, `${url}/api/${api}/system/status`, {
    headers: { 'x-api-key': apiKey, accept: 'application/json' },
  });
  if (reply.status === 401 || reply.status === 403) return refusedKey(name);
  const status = reply.ok ? ((await json(reply)) as { appName?: unknown; version?: unknown } | null) : null;
  if (typeof status?.appName !== 'string') return notThis(name);
  if (status.appName.toLowerCase() !== service) {
    return bad(`That address belongs to ${status.appName}, not ${name}. Check the port number.`);
  }
  return good(service, status.version);
}

async function testSeerr(fetcher: Fetch, url: string, apiKey: string): Promise<TestResult> {
  // Needs no key, so it only shows that this is Seerr.
  const open = await call(fetcher, `${url}/api/v1/status?checkUpdateAvailable=false`);
  const status = open.ok ? ((await json(open)) as { version?: unknown; commitTag?: unknown } | null) : null;
  if (typeof status?.version !== 'string' || !('commitTag' in status)) return notThis('Seerr');
  const me = await call(fetcher, `${url}/api/v1/auth/me`, { headers: { 'x-api-key': apiKey } });
  if (me.status === 401 || me.status === 403) return refusedKey('Seerr');
  if (!me.ok) return bad(`Seerr answered with an error (${me.status}). Its own log may say why.`);
  return good('seerr', status.version);
}

async function testQbittorrent(fetcher: Fetch, url: string, credentials: Credentials): Promise<TestResult> {
  const api = `${url}/api/v2`;
  const isVersion = (text: string) => /^v?\d+\.\d+/.test(text) && text.length < 40;

  if (credentials.method === 'key') {
    const reply = await call(fetcher, `${api}/app/version`, {
      headers: { authorization: `Bearer ${credentials.apiKey}` },
    });
    if (reply.status === 401 || reply.status === 403) {
      return bad(
        'qBittorrent refused that key. Keys need version 5.2 or newer. On older versions, use a password.',
        'refused',
      );
    }
    const version = reply.ok ? await reply.text() : '';
    return isVersion(version) ? good('qbittorrent', version) : notThis('qBittorrent');
  }

  // qBittorrent refuses a sign-in whose origin isn't its own address.
  const origin = new URL(url).origin;
  const login = await call(fetcher, `${api}/auth/login`, {
    method: 'POST',
    headers: { origin, referer: origin },
    body: new URLSearchParams({ username: credentials.username, password: credentials.password }),
  });
  if (login.status === 403) {
    return bad(
      'qBittorrent has blocked Lookerr after too many wrong tries. Wait an hour or restart qBittorrent.',
      'refused',
    );
  }
  const cookie = login.headers.getSetCookie()[0]?.split(';')[0];
  // Before 5.2.0 a wrong password also answers 200, but without a cookie.
  if (login.status === 401 || (login.status === 200 && !cookie && (await login.text()).startsWith('Fail'))) {
    return bad(
      'qBittorrent refused that username or password. Too many wrong tries can block Lookerr, so check them before testing again.',
      'refused',
    );
  }
  if (!login.ok || !cookie) return notThis('qBittorrent');
  const headers = { cookie, origin, referer: origin };
  const reply = await call(fetcher, `${api}/app/version`, { headers });
  const version = reply.ok ? await reply.text() : '';
  // Tidy up: a test shouldn't leave a session open.
  await call(fetcher, `${api}/auth/logout`, { method: 'POST', headers }).catch(() => {});
  return isVersion(version) ? good('qbittorrent', version) : notThis('qBittorrent');
}
