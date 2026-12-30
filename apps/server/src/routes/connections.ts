import { type ConnectionInput, SERVICES, type ServiceId } from '@lookerr/shared';
import type { FastifyInstance } from 'fastify';
import type { Context } from '../app.ts';

const text = { type: 'string', maxLength: 2000 };
const schema = {
  params: { type: 'object', properties: { service: { enum: [...SERVICES] } } },
  body: {
    type: 'object',
    required: ['url', 'method'],
    properties: { url: text, method: { enum: ['key', 'password'] }, apiKey: text, username: text, password: text },
  },
};

interface Route {
  Params: { service: ServiceId };
  Body: ConnectionInput;
}

export function connectionRoutes(api: FastifyInstance, { connections }: Context) {
  api.get('/api/connections', { config: { access: 'admin' } }, async () => connections.list());
  api.get('/api/connections/status', { config: { access: 'admin' } }, async () => connections.status());
  api.delete<Pick<Route, 'Params'>>(
    '/api/connections/:service',
    { config: { access: 'admin' }, schema: { params: schema.params } },
    async (req) => {
      connections.remove(req.params.service);
      return { ok: true };
    },
  );
  api.post<Route>('/api/connections/:service/test', { config: { access: 'admin' }, schema }, async (req) =>
    connections.test(req.params.service, req.body),
  );
  api.put<Route>('/api/connections/:service', { config: { access: 'admin' }, schema }, async (req) =>
    connections.save(req.params.service, req.body),
  );
}
