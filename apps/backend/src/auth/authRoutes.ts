/**
 * Auth routes: login, logout, me, csrf-token
 */

import type { FastifyInstance } from 'fastify';
import { LoginSchema } from '@panel/shared';
import { verifyPassword, createSession, deleteSession } from './authService';
import { requireAuth } from './authMiddleware';
import { auditLog } from '../audit/auditLog';
import { generateCsrfToken } from '../security/csrf';
import { prisma } from '../db';
import { config } from '../config';

const COOKIE_OPTS = {
  httpOnly: true,
  secure: config.isProduction,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
};

export async function authRoutes(app: FastifyInstance) {
  // GET /api/auth/csrf — issue a CSRF token
  app.get('/api/auth/csrf', async (request, reply) => {
    const token = generateCsrfToken();
    reply.setCookie('csrf-token', token, {
      httpOnly: false, // readable by JS so it can be put in header
      secure: config.isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    return reply.send({ ok: true, data: { token } });
  });

  // POST /api/auth/login
  app.post('/api/auth/login', async (request, reply) => {
    const parsed = LoginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: 'Invalid request body',
        code: 'VALIDATION_ERROR',
        details: parsed.error.issues,
      });
    }

    const { username, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || !user.active) {
      // Delay to prevent timing attacks even on missing user
      await new Promise((r) => setTimeout(r, 200 + Math.random() * 100));
      return reply.status(401).send({ ok: false, error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid) {
      await auditLog(user.id, 'USER_LOGIN', 'user', user.id, { success: false });
      return reply.status(401).send({ ok: false, error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    const sessionId = await createSession(user.id);
    const csrfToken = generateCsrfToken();

    reply.setCookie('session-id', sessionId, COOKIE_OPTS);
    reply.setCookie('csrf-token', csrfToken, {
      httpOnly: false,
      secure: config.isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });

    await auditLog(user.id, 'USER_LOGIN', 'user', user.id, { success: true });

    return reply.send({
      ok: true,
      data: {
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
        },
        csrfToken,
      },
    });
  });

  // POST /api/auth/logout
  app.post(
    '/api/auth/logout',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      if (request.sessionId) {
        await deleteSession(request.sessionId);
        await auditLog(request.user!.id, 'USER_LOGOUT', 'user', request.user!.id);
      }
      reply.clearCookie('session-id', { path: '/' });
      reply.clearCookie('csrf-token', { path: '/' });
      return reply.send({ ok: true, data: null });
    }
  );

  // GET /api/auth/me
  app.get(
    '/api/auth/me',
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const u = request.user!;
      return reply.send({
        ok: true,
        data: {
          id: u.id,
          username: u.username,
          email: u.email,
          role: u.role,
          active: u.active,
          createdAt: u.createdAt,
        },
      });
    }
  );
}
