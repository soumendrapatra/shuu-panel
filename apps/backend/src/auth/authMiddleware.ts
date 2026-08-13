/**
 * Auth middleware — authenticate requests via session cookie.
 * Attaches request.user and request.sessionId.
 */

import type { FastifyRequest, FastifyReply } from 'fastify';
import { getSession } from './authService';
import type { User } from '@prisma/client';

// Augment Fastify request type
declare module 'fastify' {
  interface FastifyRequest {
    user?: User;
    sessionId?: string;
  }
}

/**
 * Require any authenticated user.
 */
export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const sessionId = (request.cookies as Record<string, string | undefined>)['session-id'];
  if (!sessionId) {
    reply.status(401).send({ ok: false, error: 'Not authenticated', code: 'NOT_AUTHENTICATED' });
    return;
  }

  const session = await getSession(sessionId);
  if (!session) {
    reply.status(401).send({ ok: false, error: 'Session expired or invalid', code: 'SESSION_INVALID' });
    return;
  }

  request.user = session.user;
  request.sessionId = sessionId;
}

/**
 * Require ADMIN role.
 * Must be used AFTER requireAuth.
 */
export async function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  if (!request.user) {
    reply.status(401).send({ ok: false, error: 'Not authenticated', code: 'NOT_AUTHENTICATED' });
    return;
  }
  if (request.user.role !== 'ADMIN') {
    reply.status(403).send({ ok: false, error: 'Admin access required', code: 'FORBIDDEN' });
  }
}

/**
 * Optionally authenticate — attach user if session is valid, continue regardless.
 */
export async function optionalAuth(
  request: FastifyRequest,
  _reply: FastifyReply
): Promise<void> {
  const sessionId = (request.cookies as Record<string, string | undefined>)['session-id'];
  if (!sessionId) return;

  const session = await getSession(sessionId);
  if (session) {
    request.user = session.user;
    request.sessionId = sessionId;
  }
}
