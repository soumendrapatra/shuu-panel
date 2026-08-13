/**
 * Server management routes — create, list, delete servers + lifecycle control.
 */

import type { FastifyInstance } from 'fastify';
import path from 'path';
import { CreateServerSchema, UpdateServerSchema } from '@panel/shared';
import { requireAuth, requireAdmin } from '../auth/authMiddleware';
import { auditLog } from '../audit/auditLog';
import { prisma } from '../db';
import { processManager } from '../process-manager/processManager';
import { allocatePort, reservePort, releasePort, validateManualPort } from '../ports/portManager';
import { ensureServerDirectory, getServerRoot, getDiskUsage } from '../files/fileManager';
import { getServerStats } from '../resources/monitor';
import { config } from '../config';

/** Verify that a user owns a server or is admin */
async function verifyServerAccess(
  serverId: string,
  userId: string,
  role: string
): Promise<{ id: string; ownerId: string; name: string } | null> {
  const server = await prisma.server.findUnique({ where: { id: serverId } });
  if (!server) return null;
  if (role !== 'ADMIN' && server.ownerId !== userId) return null;
  return server;
}

export async function serverRoutes(app: FastifyInstance) {
  // ─── Admin: List all servers ────────────────────────────────────────────────
  app.get(
    '/api/admin/servers',
    { preHandler: [requireAuth, requireAdmin] },
    async (_req, reply) => {
      const servers = await prisma.server.findMany({
        include: { owner: { select: { id: true, username: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return reply.send({ ok: true, data: servers });
    }
  );

  // ─── Admin: Create server ───────────────────────────────────────────────────
  app.post(
    '/api/admin/servers',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const parsed = CreateServerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
      }

      const data = parsed.data;

      // Verify owner exists
      const owner = await prisma.user.findUnique({ where: { id: data.ownerId } });
      if (!owner) return reply.status(400).send({ ok: false, error: 'Owner not found' });

      // Allocate or validate port
      let port = data.allocatedPort;
      if (port) {
        await validateManualPort(port);
      } else {
        port = await allocatePort();
      }


      const server = await prisma.server.create({
        data: {
          name: data.name,
          ownerId: data.ownerId,
          runtime: data.runtime,
          startupExecutable: data.startupExecutable,
          startupArguments: JSON.stringify(data.startupArguments),
          workingDirectory: '', // will be updated after we have the ID
          environmentJson: JSON.stringify(data.environmentJson),
          allocatedPort: port,
          memoryLimitMb: data.memoryLimitMb,
          cpuLimitPct: data.cpuLimitPct,
          diskLimitMb: data.diskLimitMb,
          status: 'STOPPED',
        },
      });

      // Now set the real working directory using the server ID
      const serverDir = getServerRoot(server.id);
      await prisma.server.update({
        where: { id: server.id },
        data: { workingDirectory: serverDir },
      });

      // Reserve port in DB
      await reservePort(server.id, port);

      // Create server directory
      ensureServerDirectory(server.id);

      await auditLog(request.user!.id, 'SERVER_CREATED', 'server', server.id, {
        name: server.name,
        runtime: server.runtime,
        port,
      });

      const fullServer = await prisma.server.findUnique({
        where: { id: server.id },
        include: { owner: { select: { id: true, username: true } } },
      });

      return reply.status(201).send({ ok: true, data: fullServer });
    }
  );

  // ─── Admin: Delete server ───────────────────────────────────────────────────
  app.delete<{ Params: { id: string } }>(
    '/api/admin/servers/:id',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const server = await prisma.server.findUnique({ where: { id: request.params.id } });
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      // Stop if running
      if (processManager.isRunning(server.id)) {
        await processManager.kill(server.id);
      }

      await releasePort(server.id);
      await prisma.server.delete({ where: { id: server.id } });
      await auditLog(request.user!.id, 'SERVER_DELETED', 'server', server.id);

      return reply.send({ ok: true, data: null });
    }
  );

  // ─── Admin: Update server ───────────────────────────────────────────────────
  app.patch<{ Params: { id: string } }>(
    '/api/admin/servers/:id',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const parsed = UpdateServerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
      }

      const server = await prisma.server.findUnique({ where: { id: request.params.id } });
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      const data = parsed.data;
      const updateData: Record<string, unknown> = {};
      if (data.name !== undefined) updateData.name = data.name;
      if (data.runtime !== undefined) updateData.runtime = data.runtime;
      if (data.startupExecutable !== undefined) updateData.startupExecutable = data.startupExecutable;
      if (data.startupArguments !== undefined) updateData.startupArguments = JSON.stringify(data.startupArguments);
      if (data.environmentJson !== undefined) updateData.environmentJson = JSON.stringify(data.environmentJson);
      if (data.memoryLimitMb !== undefined) updateData.memoryLimitMb = data.memoryLimitMb;
      if (data.cpuLimitPct !== undefined) updateData.cpuLimitPct = data.cpuLimitPct;
      if (data.diskLimitMb !== undefined) updateData.diskLimitMb = data.diskLimitMb;

      if (data.allocatedPort !== undefined && data.allocatedPort !== server.allocatedPort) {
        await validateManualPort(data.allocatedPort, server.id);
        await reservePort(server.id, data.allocatedPort);
        updateData.allocatedPort = data.allocatedPort;
      }

      const updated = await prisma.server.update({
        where: { id: server.id },
        data: updateData,
        include: { owner: { select: { id: true, username: true } } },
      });

      await auditLog(request.user!.id, 'SERVER_UPDATED', 'server', server.id);
      return reply.send({ ok: true, data: updated });
    }
  );

  // ─── Client: List my servers ────────────────────────────────────────────────
  app.get(
    '/api/servers',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const where = request.user!.role === 'ADMIN'
        ? {}
        : { ownerId: request.user!.id };

      const servers = await prisma.server.findMany({
        where,
        include: { owner: { select: { id: true, username: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return reply.send({ ok: true, data: servers });
    }
  );

  // ─── Client: Get single server ──────────────────────────────────────────────
  app.get<{ Params: { id: string } }>(
    '/api/servers/:id',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(
        request.params.id,
        request.user!.id,
        request.user!.role
      );
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      const full = await prisma.server.findUnique({
        where: { id: request.params.id },
        include: { owner: { select: { id: true, username: true } } },
      });
      return reply.send({ ok: true, data: full });
    }
  );

  // ─── Lifecycle: Start ───────────────────────────────────────────────────────
  app.post<{ Params: { id: string } }>(
    '/api/servers/:id/start',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(
        request.params.id, request.user!.id, request.user!.role
      );
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        await processManager.start(request.params.id);
        await auditLog(request.user!.id, 'SERVER_STARTED', 'server', request.params.id);
        return reply.send({ ok: true, data: { status: 'STARTING' } });
      } catch (err: any) {
        return reply.status(400).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Lifecycle: Stop ────────────────────────────────────────────────────────
  app.post<{ Params: { id: string } }>(
    '/api/servers/:id/stop',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(
        request.params.id, request.user!.id, request.user!.role
      );
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        await processManager.stop(request.params.id);
        await auditLog(request.user!.id, 'SERVER_STOPPED', 'server', request.params.id);
        return reply.send({ ok: true, data: { status: 'STOPPING' } });
      } catch (err: any) {
        return reply.status(400).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Lifecycle: Restart ─────────────────────────────────────────────────────
  app.post<{ Params: { id: string } }>(
    '/api/servers/:id/restart',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(
        request.params.id, request.user!.id, request.user!.role
      );
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        await processManager.restart(request.params.id);
        await auditLog(request.user!.id, 'SERVER_RESTARTED', 'server', request.params.id);
        return reply.send({ ok: true, data: { status: 'STARTING' } });
      } catch (err: any) {
        return reply.status(400).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Lifecycle: Kill ─────────────────────────────────────────────────────────
  app.post<{ Params: { id: string } }>(
    '/api/servers/:id/kill',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(
        request.params.id, request.user!.id, request.user!.role
      );
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      await processManager.kill(request.params.id);
      await auditLog(request.user!.id, 'SERVER_KILLED', 'server', request.params.id);
      return reply.send({ ok: true, data: { status: 'STOPPED' } });
    }
  );

  // ─── Stats ──────────────────────────────────────────────────────────────────
  app.get<{ Params: { id: string } }>(
    '/api/servers/:id/stats',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(
        request.params.id, request.user!.id, request.user!.role
      );
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      const stats = await getServerStats(request.params.id);
      const diskBytes = getDiskUsage(request.params.id);
      return reply.send({ ok: true, data: { ...stats, diskMb: Math.round(diskBytes / 1024 / 1024) } });
    }
  );
}
