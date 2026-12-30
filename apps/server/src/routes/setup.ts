import type { AppState, PlexServer } from '@lookerr/shared';
import type { FastifyInstance } from 'fastify';
import { type Context, SETUP, tooMany } from '../app.ts';
import { Attempts } from '../attempts.ts';
import { setSetting } from '../db.ts';
import { GRANT_LASTS } from '../setup.ts';

const text = (maxLength: number) => ({ type: 'string', maxLength });

export function setupRoutes(api: FastifyInstance, context: Context) {
  const { db, setup, users, connections, setCookie, signIn } = context;
  const tries = new Attempts(5, 15 * 60_000);

  api.get('/api/state', { config: { access: 'public' } }, async (req): Promise<AppState> => {
    const { user } = req;
    const services = user ? connections.services() : [];
    if (setup.finished) return { phase: 'ready', step: null, user, services };
    if (user?.owner) return { phase: 'setup', step: 'services', user, services };
    const token = req.cookies[SETUP];
    if (!setup.allows(token)) return { phase: 'claim', step: null, user: null, services };
    return { phase: 'setup', step: setup.pendingOwner(token) ? 'server' : 'plex', user: null, services };
  });

  api.post<{ Body: { code: string } }>(
    '/api/setup/claim',
    {
      config: { access: 'public' },
      schema: { body: { type: 'object', required: ['code'], properties: { code: text(40) } } },
    },
    async (req, reply) => {
      if (setup.finished) {
        return reply.code(409).send({ error: 'already_set_up', message: 'Lookerr is already set up.' });
      }
      const wait = tries.waitLeft(req.ip);
      if (wait) return reply.code(429).send(tooMany(wait));
      const token = setup.claim(req.body.code);
      if (!token) {
        const triesLeft = tries.fail(req.ip);
        req.log.warn({ ip: req.ip }, 'wrong setup code');
        if (!triesLeft) return reply.code(429).send(tooMany(tries.waitMs));
        return reply.code(403).send({
          error: 'wrong_code',
          message: `That code doesn’t match. Copy the newest one from the container log. You have ${triesLeft} ${triesLeft === 1 ? 'try' : 'tries'} left before a 15 minute wait.`,
          triesLeft,
        });
      }
      tries.clear(req.ip);
      setCookie(req, reply, SETUP, token, GRANT_LASTS);
      return { ok: true };
    },
  );

  api.get('/api/setup/servers', { config: { access: 'setup' } }, async (req): Promise<PlexServer[]> => {
    const servers = setup.pendingOwner(req.cookies[SETUP])?.servers ?? [];
    return [...servers].sort((a, b) => Number(b.owned) - Number(a.owned));
  });

  /** Goes back to the Plex step to use another account. */
  api.post('/api/setup/other-account', { config: { access: 'setup' } }, async (req) => {
    setup.setPendingOwner(req.cookies[SETUP], undefined);
    return { ok: true };
  });

  api.post<{ Body: { id: string } }>(
    '/api/setup/server',
    {
      config: { access: 'setup' },
      schema: { body: { type: 'object', required: ['id'], properties: { id: text(200) } } },
    },
    async (req, reply) => {
      const token = req.cookies[SETUP];
      const owner = setup.pendingOwner(token);
      const server = owner?.servers.find((x) => x.id === req.body.id);
      if (!owner || !server?.owned) {
        return reply.code(403).send({ error: 'not_owner', message: 'Only the owner of a server can choose it.' });
      }
      const id = users.createOwner(owner, server);
      setup.setPendingOwner(token, undefined);
      signIn(req, reply, id);
      return { ok: true };
    },
  );

  api.post('/api/setup/finish', { config: { access: 'admin' } }, async (_req, reply) => {
    setSetting(db, 'setup_finished', '1');
    reply.clearCookie(SETUP, { path: '/' });
    return { ok: true };
  });
}
