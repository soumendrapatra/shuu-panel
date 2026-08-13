/**
 * CSRF protection using double-submit cookie pattern.
 *
 * - On login, a random CSRF token is set in a readable cookie (csrf-token)
 * - On mutating requests (POST/PUT/PATCH/DELETE), the client must send
 *   the same token in the X-CSRF-Token header
 * - We compare header vs. cookie value (same-origin enforced)
 */

import crypto from 'crypto';
import type { FastifyRequest, FastifyReply } from 'fastify';

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Verify CSRF token for mutating requests.
 * Call this in a preHandler hook on protected routes.
 */
export async function csrfVerify(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(request.method)) return;

  // Exempt login from CSRF checks
  if (request.url === '/api/auth/login') return;

  const tokenFromCookie = (request.cookies as Record<string, string | undefined>)['csrf-token'];
  const tokenFromHeader = request.headers['x-csrf-token'] as string | undefined;

  if (!tokenFromCookie || !tokenFromHeader) {
    reply.status(403).send({ ok: false, error: 'CSRF token missing', code: 'CSRF_MISSING' });
    return;
  }

  // Constant-time comparison
  if (
    tokenFromCookie.length !== tokenFromHeader.length ||
    !crypto.timingSafeEqual(Buffer.from(tokenFromCookie), Buffer.from(tokenFromHeader))
  ) {
    reply.status(403).send({ ok: false, error: 'CSRF token mismatch', code: 'CSRF_INVALID' });
  }
}
