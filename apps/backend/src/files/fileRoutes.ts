/**
 * File manager routes — list, upload, download, create, delete, rename, edit.
 */

import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth/authMiddleware';
import { auditLog } from '../audit/auditLog';
import { prisma } from '../db';
import * as fm from '../files/fileManager';
import { config } from '../config';
import { ForbiddenPathError } from '../security/pathSafety';
import type { MultipartFile } from '@fastify/multipart';

async function verifyServerAccess(serverId: string, userId: string, role: string) {
  const server = await prisma.server.findUnique({ where: { id: serverId } });
  if (!server) return null;
  if (role !== 'ADMIN' && server.ownerId !== userId) return null;
  return server;
}

export async function fileRoutes(app: FastifyInstance) {
  // ─── List directory ─────────────────────────────────────────────────────────
  app.get<{ Params: { id: string }; Querystring: { path?: string } }>(
    '/api/servers/:id/files',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        const files = await fm.listDirectory(request.params.id, request.query.path || '.');
        return reply.send({ ok: true, data: files });
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Read file ──────────────────────────────────────────────────────────────
  app.get<{ Params: { id: string }; Querystring: { path: string } }>(
    '/api/servers/:id/files/read',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        const content = await fm.readFile(request.params.id, request.query.path);
        return reply.send({ ok: true, data: { content } });
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Write/edit file ────────────────────────────────────────────────────────
  app.put<{ Params: { id: string }; Body: { path: string; content: string } }>(
    '/api/servers/:id/files',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      const { path: filePath, content } = request.body || {};
      if (!filePath || content === undefined) {
        return reply.status(400).send({ ok: false, error: 'path and content required' });
      }

      try {
        await fm.writeFile(request.params.id, filePath, content);
        return reply.send({ ok: true, data: null });
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Create file ────────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: { path: string } }>(
    '/api/servers/:id/files/create',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        await fm.createFile(request.params.id, request.body.path);
        return reply.status(201).send({ ok: true, data: null });
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Create directory ───────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: { path: string } }>(
    '/api/servers/:id/files/mkdir',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        await fm.createDirectory(request.params.id, request.body.path);
        return reply.status(201).send({ ok: true, data: null });
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Delete file/directory ──────────────────────────────────────────────────
  app.delete<{ Params: { id: string }; Querystring: { path: string } }>(
    '/api/servers/:id/files',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        await fm.deletePath(request.params.id, request.query.path);
        await auditLog(request.user!.id, 'FILE_DELETED', 'server', request.params.id, { path: request.query.path });
        return reply.send({ ok: true, data: null });
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Rename ─────────────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Body: { oldPath: string; newPath: string } }>(
    '/api/servers/:id/files/rename',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      const { oldPath, newPath } = request.body || {};
      if (!oldPath || !newPath) return reply.status(400).send({ ok: false, error: 'oldPath and newPath required' });

      try {
        await fm.renamePath(request.params.id, oldPath, newPath);
        await auditLog(request.user!.id, 'FILE_RENAMED', 'server', request.params.id, { oldPath, newPath });
        return reply.send({ ok: true, data: null });
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Download ───────────────────────────────────────────────────────────────
  app.get<{ Params: { id: string }; Querystring: { path: string } }>(
    '/api/servers/:id/files/download',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      try {
        const absPath = fm.resolveForDownload(request.params.id, request.query.path);
        const filename = absPath.split('/').pop() || 'download';
        reply.header('Content-Disposition', `attachment; filename="${filename}"`);
        return reply.sendFile(filename, absPath.replace(filename, ''));
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );

  // ─── Upload ─────────────────────────────────────────────────────────────────
  app.post<{ Params: { id: string }; Querystring: { dir?: string } }>(
    '/api/servers/:id/files/upload',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const server = await verifyServerAccess(request.params.id, request.user!.id, request.user!.role);
      if (!server) return reply.status(404).send({ ok: false, error: 'Server not found' });

      const MAX_BYTES = config.maxUploadMb * 1024 * 1024;
      const uploadedFiles: string[] = [];

      try {
        const parts = request.parts({ limits: { fileSize: MAX_BYTES } });
        for await (const part of parts) {
          if (part.type !== 'file') continue;
          const file = part as MultipartFile;
          const chunks: Buffer[] = [];
          for await (const chunk of file.file) {
            chunks.push(chunk);
          }
          const buffer = Buffer.concat(chunks);

          await fm.saveUpload(
            request.params.id,
            request.query.dir || '.',
            file.filename,
            buffer
          );
          uploadedFiles.push(file.filename);
          await auditLog(request.user!.id, 'FILE_UPLOADED', 'server', request.params.id, {
            filename: file.filename,
            size: buffer.length,
          });
        }

        return reply.send({ ok: true, data: { uploaded: uploadedFiles } });
      } catch (err: any) {
        if (err instanceof ForbiddenPathError) return reply.status(403).send({ ok: false, error: err.message });
        return reply.status(500).send({ ok: false, error: err.message });
      }
    }
  );
}
