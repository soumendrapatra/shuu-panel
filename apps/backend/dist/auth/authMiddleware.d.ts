/**
 * Auth middleware — authenticate requests via session cookie.
 * Attaches request.user and request.sessionId.
 */
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { User } from '@prisma/client';
declare module 'fastify' {
    interface FastifyRequest {
        user?: User;
        sessionId?: string;
    }
}
/**
 * Require any authenticated user.
 */
export declare function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void>;
/**
 * Require ADMIN role.
 * Must be used AFTER requireAuth.
 */
export declare function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void>;
/**
 * Optionally authenticate — attach user if session is valid, continue regardless.
 */
export declare function optionalAuth(request: FastifyRequest, _reply: FastifyReply): Promise<void>;
//# sourceMappingURL=authMiddleware.d.ts.map