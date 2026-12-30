import { existsSync } from 'node:fs';
import { join } from 'node:path';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import type { CurrentUser } from '@lookerr/shared';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import type { Config } from './config.ts';
import { Connections } from './connections.ts';
import type { Db } from './db.ts';
import { Plex } from './plex.ts';
import { authRoutes } from './routes/auth.ts';
import { connectionRoutes } from './routes/connections.ts';
import { peopleRoutes } from './routes/people.ts';
import { setupRoutes } from './routes/setup.ts';
import type { Redactor, SecretBox } from './secrets.ts';
import { IDLE_LIMIT, Sessions } from './sessions.ts';
import { Setup } from './setup.ts';
import { Users } from './users.ts';

/**
 * public: anyone. setup: a browser that entered the setup code.
 * user: anyone signed in. admin: admins only.
 */
export type Access = 'public' | 'setup' | 'user' | 'admin';

declare module 'fastify' {
  interface FastifyContextConfig {
    access?: Access;
  }
  interface FastifyRequest {
    user: CurrentUser | null;
  }
}

export interface Deps {
  config: Config;
  db: Db;
  redactor: Redactor;
  box: SecretBox;
  /** Used for every call to another service. Tests replace it. */
  fetch?: typeof fetch;
  /** Where log lines go. Tests replace it. */
  writeLog?: (line: string) => void;
}

export const SESSION = 'lookerr_session';
export const SETUP = 'lookerr_setup';

export type Context = ReturnType<typeof createContext>;

function createContext(deps: Deps) {
  const { config, db, box, redactor } = deps;
  const call = deps.fetch ?? fetch;
  const sessions = new Sessions(db);
  const plex = new Plex(db, call);
  const setCookie = (req: FastifyRequest, reply: FastifyReply, name: string, value: string, ms: number) =>
    reply.setCookie(name, value, {
      path: '/',
      httpOnly: true,
      // Lax, not strict: coming back from Plex's page must keep the session.
      sameSite: 'lax',
      secure: req.protocol === 'https' || config.publicUrl?.protocol === 'https:',
      maxAge: Math.floor(ms / 1000),
    });
  return {
    config,
    db,
    redactor,
    sessions,
    plex,
    setup: new Setup(db),
    users: new Users({ db, box, redactor, plex, sessions }),
    connections: new Connections({ db, box, redactor, fetch: call }),
    setCookie,
    signIn: (req: FastifyRequest, reply: FastifyReply, userId: number) =>
      setCookie(req, reply, SESSION, sessions.create(userId), IDLE_LIMIT),
  };
}

const HEADERS = {
  'content-security-policy':
    "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
};

export function buildApp(deps: Deps) {
  const { config, redactor, writeLog = (line) => process.stdout.write(line) } = deps;
  const context = createContext(deps);
  const { sessions, setup } = context;
  const app = Fastify({
    trustProxy: config.trustProxy as boolean,
    bodyLimit: 100_000,
    // Browsers hold spare connections open, which would keep a restart waiting.
    forceCloseConnections: true,
    logger: {
      level: 'info',
      stream: { write: (line: string) => writeLog(redactor.clean(line)) },
      serializers: {
        // Addresses only: query strings, headers and bodies can carry secrets.
        req: (req) => ({ method: req.method, path: req.url?.split('?')[0], ip: req.ip }),
      },
    },
  });
  app.register(cookie);
  app.decorateRequest('user', null);

  // A route that forgets to say who may use it stops the server from starting.
  app.addHook('onRoute', (route) => {
    if (!route.config?.access) throw new Error(`${route.method} ${route.url} does not declare its access`);
  });

  app.addHook('onRequest', async (req, reply) => {
    reply.headers(HEADERS);
    if (req.url.startsWith('/api/')) reply.header('cache-control', 'no-store');

    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !sameOrigin(req, config)) {
      return reply.code(403).send({ error: 'wrong_origin', message: 'This request did not come from Lookerr.' });
    }

    const token = req.cookies[SESSION];
    req.user = token ? sessions.find(token) : null;

    const access = req.routeOptions.config.access;
    // No access set means no route matched, which ends in a 404.
    if (!access || access === 'public') return;
    if (access === 'setup') {
      if (setup.allows(req.cookies[SETUP])) return;
      return reply.code(403).send({ error: 'setup_code_needed', message: 'Enter the setup code first.' });
    }
    if (!req.user) return reply.code(401).send({ error: 'signed_out', message: 'Sign in to continue.' });
    if (access === 'admin' && req.user.role !== 'admin') {
      return reply.code(403).send({ error: 'admins_only', message: 'Only admins can do that.' });
    }
  });

  app.setErrorHandler<Error & { statusCode?: number }>((error, req, reply) => {
    const code = error.statusCode ?? 500;
    if (code >= 500) req.log.error({ err: error }, 'request failed');
    return reply
      .code(code)
      .send(
        code >= 500
          ? { error: 'server_error', message: 'Something went wrong in Lookerr. The log has the details.' }
          : { error: 'bad_request', message: 'That request was not valid.' },
      );
  });

  // Inside a plugin so that the hooks above are in place for every route.
  app.register(async (api) => {
    api.get('/api/health', { config: { access: 'public' }, logLevel: 'warn' }, async () => ({ ok: true }));

    setupRoutes(api, context);
    authRoutes(api, context);
    connectionRoutes(api, context);
    peopleRoutes(api, context);

    if (existsSync(config.webDir)) {
      await api.register(fastifyStatic, { root: config.webDir, serve: false });
      api.get<{ Params: { '*': string } }>('/*', { config: { access: 'public' }, logLevel: 'warn' }, (req, reply) => {
        const path = req.params['*'];
        if (path.startsWith('api/')) return notFound(reply);
        if (path.startsWith('assets/')) return reply.sendFile(path, { maxAge: '1y', immutable: true });
        // Any other address is a page inside the app.
        return reply.sendFile('index.html', { cacheControl: false });
      });
    }
  });
  app.setNotFoundHandler((_req, reply) => notFound(reply));

  return { app, ...context };
}

const notFound = (reply: FastifyReply) =>
  reply.code(404).send({ error: 'not_found', message: 'There is nothing at that address.' });

export const tooMany = (wait: number) => ({
  error: 'too_many_tries',
  message: `Too many tries. Wait ${Math.ceil(wait / 60_000)} minutes, then try again.`,
  retryAfterSeconds: Math.ceil(wait / 1000),
});

/** Stops other websites from making changes with a signed-in person's cookie. */
function sameOrigin(req: FastifyRequest, config: Config): boolean {
  const origin = req.headers.origin;
  if (!origin || !URL.canParse(origin)) return false;
  const url = new URL(origin);
  return url.origin === config.publicUrl?.origin || url.host === req.host;
}

export const webBuilt = (config: Config) => existsSync(join(config.webDir, 'index.html'));
