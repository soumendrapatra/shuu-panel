/**
 * User management routes — admin only.
 */

import type { FastifyInstance } from 'fastify';
import { CreateUserSchema, UpdateUserSchema } from '@panel/shared';
import { requireAuth, requireAdmin } from '../auth/authMiddleware';
import { hashPassword } from '../auth/authService';
import { auditLog } from '../audit/auditLog';
import { prisma } from '../db';

export async function userRoutes(app: FastifyInstance) {
  // All user admin routes require auth + admin role
  const preHandler = [requireAuth, requireAdmin];

  // GET /api/admin/users
  app.get('/api/admin/users', { preHandler }, async (_req, reply) => {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { servers: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return reply.send({ ok: true, data: users });
  });

  // GET /api/admin/users/:id
  app.get<{ Params: { id: string } }>(
    '/api/admin/users/:id',
    { preHandler },
    async (request, reply) => {
      const user = await prisma.user.findUnique({
        where: { id: request.params.id },
        select: {
          id: true, username: true, email: true, role: true,
          active: true, createdAt: true, updatedAt: true,
          servers: { select: { id: true, name: true, status: true } },
        },
      });
      if (!user) return reply.status(404).send({ ok: false, error: 'User not found' });
      return reply.send({ ok: true, data: user });
    }
  );

  // POST /api/admin/users — create user
  app.post('/api/admin/users', { preHandler }, async (request, reply) => {
    const parsed = CreateUserSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
    }

    const { username, email, password, role } = parsed.data;

    const existing = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
    });
    if (existing) {
      return reply.status(409).send({ ok: false, error: 'Username or email already exists' });
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: { username, email, passwordHash, role },
      select: { id: true, username: true, email: true, role: true, active: true, createdAt: true },
    });

    await auditLog(request.user!.id, 'USER_CREATED', 'user', user.id, { username, role });
    return reply.status(201).send({ ok: true, data: user });
  });

  // PATCH /api/admin/users/:id — update user
  app.patch<{ Params: { id: string } }>(
    '/api/admin/users/:id',
    { preHandler },
    async (request, reply) => {
      const parsed = UpdateUserSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
      }

      const { email, password, role, active } = parsed.data;
      const updateData: Record<string, unknown> = {};
      if (email !== undefined) updateData.email = email;
      if (role !== undefined) updateData.role = role;
      if (active !== undefined) updateData.active = active;
      if (password !== undefined) updateData.passwordHash = await hashPassword(password);

      const user = await prisma.user.update({
        where: { id: request.params.id },
        data: updateData,
        select: { id: true, username: true, email: true, role: true, active: true },
      });

      await auditLog(request.user!.id, 'USER_UPDATED', 'user', user.id, { changes: Object.keys(updateData) });
      return reply.send({ ok: true, data: user });
    }
  );

  // DELETE /api/admin/users/:id
  app.delete<{ Params: { id: string } }>(
    '/api/admin/users/:id',
    { preHandler },
    async (request, reply) => {
      if (request.params.id === request.user!.id) {
        return reply.status(400).send({ ok: false, error: 'Cannot delete yourself' });
      }

      await prisma.user.delete({ where: { id: request.params.id } });
      await auditLog(request.user!.id, 'USER_DELETED', 'user', request.params.id);
      return reply.send({ ok: true, data: null });
    }
  );
}
