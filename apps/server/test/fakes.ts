/**
 * Stand-ins for Plex and the media apps, so tests never touch a real server.
 * Replies follow the documentation listed in docs/STAGE-1-PLAN.md.
 */
export const KEY = 'correct-api-key-0123456789';

interface Account {
  id: number;
  username: string;
  servers: { id: string; name: string; owned: boolean }[];
}

const living = { id: 'server-living', name: 'Living Room' };

export function fakeWorld() {
  const accounts: Record<string, Account> = {
    'token-alex': {
      id: 1,
      username: 'Alex',
      servers: [
        { ...living, owned: true },
        { id: 'server-riley', name: 'Riley’s Plex', owned: false },
      ],
    },
    'token-jordan': { id: 2, username: 'Jordan', servers: [{ ...living, owned: false }] },
    'token-stranger': { id: 3, username: 'stranger_k', servers: [] },
  };
  const world = {
    accounts,
    /** Who signs in on Plex's page next. Null means nobody finished. */
    signsIn: 'token-alex' as string | null,
    plexDown: false,
    refused: new Set<string>(),
    /** Hosts that don't answer. */
    offline: new Set<string>(),
    qbitPassword: 'right-password',
    /** Every call made, to check where secrets were sent. */
    calls: [] as { url: string; headers: Headers }[],
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      world.calls.push({ url: url.href, headers });
      if (url.hostname.endsWith('plex.tv')) return plex(url, headers);
      return app(url, headers, init);
    }) as typeof fetch,
  };

  function plex(url: URL, headers: Headers): Response {
    if (world.plexDown) return new Response('busy', { status: 503 });
    if (!headers.get('x-plex-client-identifier')) return new Response('', { status: 400 });
    if (url.pathname === '/api/v2/pins') return Response.json({ id: 77, code: 'pin-code' }, { status: 201 });
    if (url.pathname === '/api/v2/pins/77') return Response.json({ id: 77, authToken: world.signsIn });
    const token = headers.get('x-plex-token') ?? '';
    const account = accounts[token];
    if (!account || world.refused.has(token)) return Response.json({ errors: [] }, { status: 401 });
    if (url.pathname === '/api/v2/user') return Response.json({ id: account.id, username: account.username });
    return Response.json([
      { name: 'Phone', provides: 'player,controller', clientIdentifier: 'phone', owned: true },
      ...account.servers.map((s) => ({ name: s.name, provides: 'server', clientIdentifier: s.id, owned: s.owned })),
    ]);
  }

  function app(url: URL, headers: Headers, init?: RequestInit): Response {
    const keyed = headers.get('x-api-key') === KEY;
    const arr = (appName: string, api: string) => {
      if (url.pathname !== `/api/${api}/system/status`) return new Response('', { status: 404 });
      return keyed ? Response.json({ appName, version: '4.0.1' }) : new Response('', { status: 401 });
    };
    if (world.offline.has(url.hostname)) throw new TypeError('fetch failed');
    switch (url.hostname) {
      case 'seerr.test':
        if (url.pathname === '/api/v1/status') return Response.json({ version: '3.2.0', commitTag: 'x' });
        return keyed ? Response.json({ id: 1 }) : Response.json({}, { status: 403 });
      case 'radarr.test':
        return arr('Radarr', 'v3');
      case 'sonarr.test':
        return arr('Sonarr', 'v3');
      case 'lidarr.test':
        return arr('Lidarr', 'v1');
      case 'website.test':
        return new Response('<html>Hello</html>');
      case 'redirects.test':
        return new Response('', { status: 302, headers: { location: 'http://elsewhere.test/' } });
      case 'qbit-new.test':
      case 'qbit-old.test':
        return qbit(url, headers, init);
      default:
        throw new TypeError('fetch failed');
    }
  }

  function qbit(url: URL, headers: Headers, init?: RequestInit): Response {
    const recent = url.hostname === 'qbit-new.test';
    if (url.pathname.endsWith('/auth/login')) {
      if (headers.get('origin') !== url.origin) return new Response('', { status: 401 });
      const form = init?.body as URLSearchParams;
      if (form.get('username') === 'blocked') return new Response('', { status: 403 });
      if (form.get('password') !== world.qbitPassword) {
        return recent ? new Response('', { status: 401 }) : new Response('Fails.');
      }
      const cookie = { 'set-cookie': `${recent ? 'QBT_SID_8080' : 'SID'}=abc; HttpOnly; path=/` };
      return recent ? new Response(null, { status: 204, headers: cookie }) : new Response('Ok.', { headers: cookie });
    }
    const allowed =
      headers.get('cookie')?.includes('SID') || (recent && headers.get('authorization') === `Bearer ${KEY}`);
    if (!allowed) return new Response('', { status: recent ? 401 : 403 });
    return new Response(recent ? 'v5.2.1' : 'v4.6.7');
  }

  return world;
}
