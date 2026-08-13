"use strict";
/**
 * Auth middleware — authenticate requests via session cookie.
 * Attaches request.user and request.sessionId.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
exports.requireAdmin = requireAdmin;
exports.optionalAuth = optionalAuth;
const authService_1 = require("./authService");
/**
 * Require any authenticated user.
 */
async function requireAuth(request, reply) {
    const sessionId = request.cookies['session-id'];
    if (!sessionId) {
        reply.status(401).send({ ok: false, error: 'Not authenticated', code: 'NOT_AUTHENTICATED' });
        return;
    }
    const session = await (0, authService_1.getSession)(sessionId);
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
async function requireAdmin(request, reply) {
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
async function optionalAuth(request, _reply) {
    const sessionId = request.cookies['session-id'];
    if (!sessionId)
        return;
    const session = await (0, authService_1.getSession)(sessionId);
    if (session) {
        request.user = session.user;
        request.sessionId = sessionId;
    }
}
//# sourceMappingURL=authMiddleware.js.map