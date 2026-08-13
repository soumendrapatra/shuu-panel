"use strict";
/**
 * Admin routes for audit logs and dashboard stats.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminRoutes = adminRoutes;
const authMiddleware_1 = require("../auth/authMiddleware");
const db_1 = require("../db");
const capabilities_1 = require("../resources/capabilities");
async function adminRoutes(app) {
    // GET /api/admin/dashboard
    app.get('/api/admin/dashboard', { preHandler: [authMiddleware_1.requireAuth, authMiddleware_1.requireAdmin] }, async (_req, reply) => {
        const [totalUsers, totalServers, servers] = await Promise.all([
            db_1.prisma.user.count(),
            db_1.prisma.server.count(),
            db_1.prisma.server.findMany({ select: { status: true } }),
        ]);
        const runningServers = servers.filter((s) => s.status === 'RUNNING').length;
        const stoppedServers = servers.filter((s) => s.status === 'STOPPED').length;
        const crashedServers = servers.filter((s) => s.status === 'CRASHED').length;
        const capabilities = (0, capabilities_1.detectCapabilities)();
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
    });
    // GET /api/admin/audit-logs
    app.get('/api/admin/audit-logs', { preHandler: [authMiddleware_1.requireAuth, authMiddleware_1.requireAdmin] }, async (request, reply) => {
        const page = Math.max(1, parseInt(request.query.page || '1', 10));
        const limit = Math.min(100, parseInt(request.query.limit || '50', 10));
        const skip = (page - 1) * limit;
        const [logs, total] = await Promise.all([
            db_1.prisma.auditLog.findMany({
                include: { user: { select: { id: true, username: true } } },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            db_1.prisma.auditLog.count(),
        ]);
        return reply.send({
            ok: true,
            data: { logs, total, page, limit, pages: Math.ceil(total / limit) },
        });
    });
    // GET /api/capabilities
    app.get('/api/capabilities', { preHandler: [authMiddleware_1.requireAuth] }, async (_req, reply) => {
        return reply.send({ ok: true, data: (0, capabilities_1.detectCapabilities)() });
    });
}
//# sourceMappingURL=adminRoutes.js.map