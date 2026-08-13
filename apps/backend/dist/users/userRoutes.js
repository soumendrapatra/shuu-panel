"use strict";
/**
 * User management routes — admin only.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.userRoutes = userRoutes;
const shared_1 = require("@panel/shared");
const authMiddleware_1 = require("../auth/authMiddleware");
const authService_1 = require("../auth/authService");
const auditLog_1 = require("../audit/auditLog");
const db_1 = require("../db");
async function userRoutes(app) {
    // All user admin routes require auth + admin role
    const preHandler = [authMiddleware_1.requireAuth, authMiddleware_1.requireAdmin];
    // GET /api/admin/users
    app.get('/api/admin/users', { preHandler }, async (_req, reply) => {
        const users = await db_1.prisma.user.findMany({
            select: {
                id: true,
                username: true,
                email: true,
                role: true,
                active: true,
                createdAt: true,
                updatedAt: true,
                _count: { select: { servers: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
        return reply.send({ ok: true, data: users });
    });
    // GET /api/admin/users/:id
    app.get('/api/admin/users/:id', { preHandler }, async (request, reply) => {
        const user = await db_1.prisma.user.findUnique({
            where: { id: request.params.id },
            select: {
                id: true, username: true, email: true, role: true,
                active: true, createdAt: true, updatedAt: true,
                servers: { select: { id: true, name: true, status: true } },
            },
        });
        if (!user)
            return reply.status(404).send({ ok: false, error: 'User not found' });
        return reply.send({ ok: true, data: user });
    });
    // POST /api/admin/users — create user
    app.post('/api/admin/users', { preHandler }, async (request, reply) => {
        const parsed = shared_1.CreateUserSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
        }
        const { username, email, password, role } = parsed.data;
        const existing = await db_1.prisma.user.findFirst({
            where: { OR: [{ username }, { email }] },
        });
        if (existing) {
            return reply.status(409).send({ ok: false, error: 'Username or email already exists' });
        }
        const passwordHash = await (0, authService_1.hashPassword)(password);
        const user = await db_1.prisma.user.create({
            data: { username, email, passwordHash, role },
            select: { id: true, username: true, email: true, role: true, active: true, createdAt: true },
        });
        await (0, auditLog_1.auditLog)(request.user.id, 'USER_CREATED', 'user', user.id, { username, role });
        return reply.status(201).send({ ok: true, data: user });
    });
    // PATCH /api/admin/users/:id — update user
    app.patch('/api/admin/users/:id', { preHandler }, async (request, reply) => {
        const parsed = shared_1.UpdateUserSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
        }
        const { email, password, role, active } = parsed.data;
        const updateData = {};
        if (email !== undefined)
            updateData.email = email;
        if (role !== undefined)
            updateData.role = role;
        if (active !== undefined)
            updateData.active = active;
        if (password !== undefined)
            updateData.passwordHash = await (0, authService_1.hashPassword)(password);
        const user = await db_1.prisma.user.update({
            where: { id: request.params.id },
            data: updateData,
            select: { id: true, username: true, email: true, role: true, active: true },
        });
        await (0, auditLog_1.auditLog)(request.user.id, 'USER_UPDATED', 'user', user.id, { changes: Object.keys(updateData) });
        return reply.send({ ok: true, data: user });
    });
    // DELETE /api/admin/users/:id
    app.delete('/api/admin/users/:id', { preHandler }, async (request, reply) => {
        if (request.params.id === request.user.id) {
            return reply.status(400).send({ ok: false, error: 'Cannot delete yourself' });
        }
        await db_1.prisma.user.delete({ where: { id: request.params.id } });
        await (0, auditLog_1.auditLog)(request.user.id, 'USER_DELETED', 'user', request.params.id);
        return reply.send({ ok: true, data: null });
    });
}
//# sourceMappingURL=userRoutes.js.map