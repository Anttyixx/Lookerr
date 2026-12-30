import type { SignInResult } from '@lookerr/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { type Context, SESSION, SETUP, tooMany } from '../app.ts';
import { Attempts } from '../attempts.ts';
import { Unreachable } from '../http.ts';
import { PlexRefused } from '../plex.ts';
import { hashToken, newToken } from '../sessions.ts';

const FLOW = 'lookerr_plex';
const FLOW_LASTS = 15 * 60_000;

export function authRoutes(api: FastifyInstance, context: Context) {
  const { setup, users, plex, sessions, redactor, setCookie, signIn } = context;
  /** Sign-ins in progress. The cookie ties each one to the browser that began it. */
  const flows = new Map<string, { pin: number; until: number }>();
  // Each start asks Plex for a PIN, so strangers can't be allowed to do it endlessly.
  const starts = new Attempts(20, FLOW_LASTS);

  const plexDown = (reply: FastifyReply) =>
    reply
      .code(502)
      .send({ error: 'plex_down', message: 'Plex isn’t answering right now. Try again in a few minutes.' });
  const setupFirst = (reply: FastifyReply) =>
    reply.code(403).send({ error: 'setup_code_needed', message: 'Enter the setup code first.' });

  api.post('/api/auth/plex/start', { config: { access: 'public' } }, async (req, reply) => {
    if (!setup.finished && !setup.allows(req.cookies[SETUP])) return setupFirst(reply);
    const wait = starts.waitLeft(req.ip);
    if (wait) return reply.code(429).send(tooMany(wait));
    starts.fail(req.ip);

    const now = Date.now();
    for (const [key, flow] of flows) if (flow.until <= now) flows.delete(key);
    try {
      const pin = await plex.createPin();
      const token = newToken();
      flows.set(hashToken(token), { pin: pin.id, until: now + FLOW_LASTS });
      setCookie(req, reply, FLOW, token, FLOW_LASTS);
      // Already checked to be Lookerr's own address.
      return { url: plex.signInUrl(pin.code, `${req.headers.origin}/auth/return`) };
    } catch (error) {
      if (error instanceof Unreachable || error instanceof PlexRefused) return plexDown(reply);
      throw error;
    }
  });

  api.post('/api/auth/plex/finish', { config: { access: 'public' } }, async (req, reply) => {
    if (!setup.finished && !setup.allows(req.cookies[SETUP])) return setupFirst(reply);
    const key = hashToken(req.cookies[FLOW] ?? '');
    const flow = flows.get(key);
    const notFinished = () =>
      reply.code(409).send({ error: 'not_finished', message: 'The Plex sign-in wasn’t finished. Try again.' });
    if (!flow || flow.until <= Date.now()) return notFinished();

    try {
      const token = await plex.claimPin(flow.pin);
      if (!token) return notFinished();
      redactor.add(token);
      const account = await plex.account(token);

      if (!setup.finished) {
        const servers = await plex.servers(token);
        setup.setPendingOwner(req.cookies[SETUP], { token, account, servers });
        flows.delete(key);
        reply.clearCookie(FLOW, { path: '/' });
        return { next: 'choose_server' } satisfies SignInResult;
      }

      const id = await users.admit(account, token);
      flows.delete(key);
      reply.clearCookie(FLOW, { path: '/' });
      if (id === null)
        return reply
          .code(403)
          .send({ error: 'no_access', message: 'This Plex account can’t see the server.', name: account.name });
      starts.clear(req.ip);
      signIn(req, reply, id);
      return { next: 'home' } satisfies SignInResult;
    } catch (error) {
      if (error instanceof PlexRefused) return notFinished();
      if (error instanceof Unreachable) return plexDown(reply);
      throw error;
    }
  });

  api.post('/api/auth/sign-out', { config: { access: 'user' } }, async (req, reply) => {
    sessions.end(req.cookies[SESSION] ?? '');
    reply.clearCookie(SESSION, { path: '/' });
    return { ok: true };
  });
}
