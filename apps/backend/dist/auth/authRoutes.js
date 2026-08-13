"use strict";
/**
 * Auth routes: login, logout, me, csrf-token
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRoutes = authRoutes;
const shared_1 = require("@panel/shared");
const authService_1 = require("./authService");
const authMiddleware_1 = require("./authMiddleware");
const auditLog_1 = require("../audit/auditLog");
const csrf_1 = require("../security/csrf");
const db_1 = require("../db");
const config_1 = require("../config");
const COOKIE_OPTS = {
    httpOnly: true,
    secure: config_1.config.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
};
async function authRoutes(app) {
    // GET /api/auth/csrf — issue a CSRF token
    app.get('/api/auth/csrf', async (request, reply) => {
        const token = (0, csrf_1.generateCsrfToken)();
        reply.setCookie('csrf-token', token, {
            httpOnly: false, // readable by JS so it can be put in header
            secure: config_1.config.isProduction,
            sameSite: 'lax',
            path: '/',
            maxAge: 7 * 24 * 60 * 60,
        });
        return reply.send({ ok: true, data: { token } });
    });
    // POST /api/auth/login
    app.post('/api/auth/login', async (request, reply) => {
        const parsed = shared_1.LoginSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.status(400).send({
                ok: false,
                error: 'Invalid request body',
                code: 'VALIDATION_ERROR',
                details: parsed.error.issues,
            });
        }
        const { username, password } = parsed.data;
        const user = await db_1.prisma.user.findUnique({ where: { username } });
        if (!user || !user.active) {
            // Delay to prevent timing attacks even on missing user
            await new Promise((r) => setTimeout(r, 200 + Math.random() * 100));
            return reply.status(401).send({ ok: false, error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
        }
        const valid = await (0, authService_1.verifyPassword)(user.passwordHash, password);
        if (!valid) {
            await (0, auditLog_1.auditLog)(user.id, 'USER_LOGIN', 'user', user.id, { success: false });
            return reply.status(401).send({ ok: false, error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
        }
        const sessionId = await (0, authService_1.createSession)(user.id);
        const csrfToken = (0, csrf_1.generateCsrfToken)();
        reply.setCookie('session-id', sessionId, COOKIE_OPTS);
        reply.setCookie('csrf-token', csrfToken, {
            httpOnly: false,
            secure: config_1.config.isProduction,
            sameSite: 'lax',
            path: '/',
            maxAge: 7 * 24 * 60 * 60,
        });
        await (0, auditLog_1.auditLog)(user.id, 'USER_LOGIN', 'user', user.id, { success: true });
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
    app.post('/api/auth/logout', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        if (request.sessionId) {
            await (0, authService_1.deleteSession)(request.sessionId);
            await (0, auditLog_1.auditLog)(request.user.id, 'USER_LOGOUT', 'user', request.user.id);
        }
        reply.clearCookie('session-id', { path: '/' });
        reply.clearCookie('csrf-token', { path: '/' });
        return reply.send({ ok: true, data: null });
    });
    // GET /api/auth/me
    app.get('/api/auth/me', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const u = request.user;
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
    });
}
//# sourceMappingURL=authRoutes.js.map