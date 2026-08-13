/**
 * Admin routes for audit logs and dashboard stats.
 */

import type { FastifyInstance } from 'fastify';
import { requireAuth, requireAdmin } from '../auth/authMiddleware';
import { prisma } from '../db';
import { processManager } from '../process-manager/processManager';
import { detectCapabilities } from '../resources/capabilities';

export async function adminRoutes(app: FastifyInstance) {
  // GET /api/admin/dashboard
  app.get(
    '/api/admin/dashboard',
    { preHandler: [requireAuth, requireAdmin] },
    async (_req, reply) => {
      const [totalUsers, totalServers, servers] = await Promise.all([
        prisma.user.count(),
        prisma.server.count(),
        prisma.server.findMany({ select: { status: true } }),
      ]);

      const runningServers = servers.filter((s) => s.status === 'RUNNING').length;
      const stoppedServers = servers.filter((s) => s.status === 'STOPPED').length;
      const crashedServers = servers.filter((s) => s.status === 'CRASHED').length;

      const capabilities = detectCapabilities();

      return reply.send({
        ok: true,
        data: {
          totalUsers,
          totalServers,
          runningServers,
          stoppedServers,
          crashedServers,
          capabilities,
        },
      });
    }
  );

  // GET /api/admin/audit-logs
  app.get<{ Querystring: { page?: string; limit?: string } }>(
    '/api/admin/audit-logs',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const page = Math.max(1, parseInt(request.query.page || '1', 10));
      const limit = Math.min(100, parseInt(request.query.limit || '50', 10));
      const skip = (page - 1) * limit;

      const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
          include: { user: { select: { id: true, username: true } } },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.auditLog.count(),
      ]);

      return reply.send({
        ok: true,
        data: { logs, total, page, limit, pages: Math.ceil(total / limit) },
      });
    }
  );

  // GET /api/capabilities
  app.get('/api/capabilities', { preHandler: [requireAuth] }, async (_req, reply) => {
    return reply.send({ ok: true, data: detectCapabilities() });
  });
}
