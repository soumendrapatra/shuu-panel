/**
 * Package installation routes — safe structured installs only.
 * Never uses shell=true with user input.
 */

import type { FastifyInstance } from 'fastify';
import { spawn } from 'child_process';
import { requireAuth } from '../auth/authMiddleware';
import { auditLog } from '../audit/auditLog';
import { prisma } from '../db';
import { validatePackageName } from '../security/pathSafety';
import { getServerRoot } from '../files/fileManager';
import { InstallPackageSchema } from '@panel/shared';

async function verifyServerAccess(serverId: string, userId: string, role: string) {
  const server = await prisma.server.findUnique({ where: { id: serverId } });
  if (!server) return null;
  if (role !== 'ADMIN' && server.ownerId !== userId) return null;
  return server;
}

export async function packageRoutes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>(
    '/api/servers/:id/packages/install',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      const parsed = InstallPackageSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
      }

      const { runtime, packageName } = parsed.data;

      if (!validatePackageName(packageName)) {
        return reply.status(400).send({ ok: false, error: 'Invalid package name' });
      }

      const cwd = getServerRoot(request.params.id);

      // Build the command safely — NEVER use shell: true with packageName
      let executable: string;
      let args: string[];

      if (runtime === 'nodejs') {
        executable = 'npm';
        args = ['install', packageName];
      } else if (runtime === 'python') {
        executable = 'python3';
        args = ['-m', 'pip', 'install', packageName];
      } else {
        return reply.status(400).send({ ok: false, error: 'Unsupported runtime for package install' });
      }

      await auditLog(request.user!.id, 'PACKAGE_INSTALLED', 'server', request.params.id, {
        runtime,
        packageName,
      });

      // Run installation and collect output
      const output = await new Promise<string>((resolve, reject) => {
        const child = spawn(executable, args, {
          cwd,
          shell: false,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { ...process.env },
        });

        let out = '';
        child.stdout?.on('data', (d: Buffer) => { out += d.toString(); });
        child.stderr?.on('data', (d: Buffer) => { out += d.toString(); });
        child.on('close', (code) => {
          if (code === 0) resolve(out);
          else reject(new Error(`Install failed (exit ${code}):\n${out}`));
        });
        child.on('error', reject);

        // Timeout after 5 minutes
        setTimeout(() => {
          child.kill('SIGKILL');
          reject(new Error('Installation timed out'));
        }, 5 * 60 * 1000);
      });

      return reply.send({ ok: true, data: { output } });
    }
  );
}
