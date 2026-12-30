import type { Role } from '@lookerr/shared';
import type { FastifyInstance } from 'fastify';
import type { Context } from '../app.ts';

export function peopleRoutes(api: FastifyInstance, { users }: Context) {
  api.get('/api/people', { config: { access: 'admin' } }, async () => users.list());

  api.put<{ Params: { id: number }; Body: { role: Role } }>(
    '/api/people/:id/role',
    {
      config: { access: 'admin' },
      schema: {
        params: { type: 'object', properties: { id: { type: 'integer' } } },
        body: { type: 'object', required: ['role'], properties: { role: { enum: ['admin', 'user'] } } },
      },
    },
    async (req, reply) => {
      if (req.params.id === req.user?.id) {
        return reply.code(403).send({ error: 'own_role', message: 'You can’t change your own role.' });
      }
      if (!users.setRole(req.params.id, req.body.role)) {
        return reply.code(403).send({ error: 'fixed_role', message: 'That person’s role can’t be changed.' });
      }
      req.log.info(`User ${req.user?.id} made user ${req.params.id} ${req.body.role}`);
      return users.list();
    },
  );
}
