"use strict";
/**
 * Server management routes — create, list, delete servers + lifecycle control.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.serverRoutes = serverRoutes;
const shared_1 = require("@panel/shared");
const authMiddleware_1 = require("../auth/authMiddleware");
const auditLog_1 = require("../audit/auditLog");
const db_1 = require("../db");
const processManager_1 = require("../process-manager/processManager");
const portManager_1 = require("../ports/portManager");
const fileManager_1 = require("../files/fileManager");
const monitor_1 = require("../resources/monitor");
/** Verify that a user owns a server or is admin */
async function verifyServerAccess(serverId, userId, role) {
    const server = await db_1.prisma.server.findUnique({ where: { id: serverId } });
    if (!server)
        return null;
    if (role !== 'ADMIN' && server.ownerId !== userId)
        return null;
    return server;
}
async function serverRoutes(app) {
    // ─── Admin: List all servers ────────────────────────────────────────────────
    app.get('/api/admin/servers', { preHandler: [authMiddleware_1.requireAuth, authMiddleware_1.requireAdmin] }, async (_req, reply) => {
        const servers = await db_1.prisma.server.findMany({
            include: { owner: { select: { id: true, username: true } } },
            orderBy: { createdAt: 'desc' },
        });
        return reply.send({ ok: true, data: servers });
    });
    // ─── Admin: Create server ───────────────────────────────────────────────────
    app.post('/api/admin/servers', { preHandler: [authMiddleware_1.requireAuth, authMiddleware_1.requireAdmin] }, async (request, reply) => {
        const parsed = shared_1.CreateServerSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
        }
        const data = parsed.data;
        // Verify owner exists
        const owner = await db_1.prisma.user.findUnique({ where: { id: data.ownerId } });
        if (!owner)
            return reply.status(400).send({ ok: false, error: 'Owner not found' });
        // Allocate or validate port
        let port = data.allocatedPort;
        if (port) {
            await (0, portManager_1.validateManualPort)(port);
        }
        else {
            port = await (0, portManager_1.allocatePort)();
        }
        const server = await db_1.prisma.server.create({
            data: {
                name: data.name,
                ownerId: data.ownerId,
                runtime: data.runtime,
                startupExecutable: data.startupExecutable,
                startupArguments: JSON.stringify(data.startupArguments),
                workingDirectory: '', // will be updated after we have the ID
                environmentJson: JSON.stringify(data.environmentJson),
                allocatedPort: port,
                memoryLimitMb: data.memoryLimitMb,
                cpuLimitPct: data.cpuLimitPct,
                diskLimitMb: data.diskLimitMb,
                status: 'STOPPED',
            },
        });
        // Now set the real working directory using the server ID
        const serverDir = (0, fileManager_1.getServerRoot)(server.id);
        await db_1.prisma.server.update({
            where: { id: server.id },
            data: { workingDirectory: serverDir },
        });
        // Reserve port in DB
        await (0, portManager_1.reservePort)(server.id, port);
        // Create server directory
        (0, fileManager_1.ensureServerDirectory)(server.id);
        await (0, auditLog_1.auditLog)(request.user.id, 'SERVER_CREATED', 'server', server.id, {
            name: server.name,
            runtime: server.runtime,
            port,
        });
        const fullServer = await db_1.prisma.server.findUnique({
            where: { id: server.id },
            include: { owner: { select: { id: true, username: true } } },
        });
        return reply.status(201).send({ ok: true, data: fullServer });
    });
    // ─── Admin: Delete server ───────────────────────────────────────────────────
    app.delete('/api/admin/servers/:id', { preHandler: [authMiddleware_1.requireAuth, authMiddleware_1.requireAdmin] }, async (request, reply) => {
        const server = await db_1.prisma.server.findUnique({ where: { id: request.params.id } });
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        // Stop if running
        if (processManager_1.processManager.isRunning(server.id)) {
            await processManager_1.processManager.kill(server.id);
        }
        await (0, portManager_1.releasePort)(server.id);
        await db_1.prisma.server.delete({ where: { id: server.id } });
        await (0, auditLog_1.auditLog)(request.user.id, 'SERVER_DELETED', 'server', server.id);
        return reply.send({ ok: true, data: null });
    });
    // ─── Admin: Update server ───────────────────────────────────────────────────
    app.patch('/api/admin/servers/:id', { preHandler: [authMiddleware_1.requireAuth, authMiddleware_1.requireAdmin] }, async (request, reply) => {
        const parsed = shared_1.UpdateServerSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
        }
        const server = await db_1.prisma.server.findUnique({ where: { id: request.params.id } });
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        const data = parsed.data;
        const updateData = {};
        if (data.name !== undefined)
            updateData.name = data.name;
        if (data.runtime !== undefined)
            updateData.runtime = data.runtime;
        if (data.startupExecutable !== undefined)
            updateData.startupExecutable = data.startupExecutable;
        if (data.startupArguments !== undefined)
            updateData.startupArguments = JSON.stringify(data.startupArguments);
        if (data.environmentJson !== undefined)
            updateData.environmentJson = JSON.stringify(data.environmentJson);
        if (data.memoryLimitMb !== undefined)
            updateData.memoryLimitMb = data.memoryLimitMb;
        if (data.cpuLimitPct !== undefined)
            updateData.cpuLimitPct = data.cpuLimitPct;
        if (data.diskLimitMb !== undefined)
            updateData.diskLimitMb = data.diskLimitMb;
        if (data.allocatedPort !== undefined && data.allocatedPort !== server.allocatedPort) {
            await (0, portManager_1.validateManualPort)(data.allocatedPort, server.id);
            await (0, portManager_1.reservePort)(server.id, data.allocatedPort);
            updateData.allocatedPort = data.allocatedPort;
        }
        const updated = await db_1.prisma.server.update({
            where: { id: server.id },
            data: updateData,
            include: { owner: { select: { id: true, username: true } } },
        });
        await (0, auditLog_1.auditLog)(request.user.id, 'SERVER_UPDATED', 'server', server.id);
        return reply.send({ ok: true, data: updated });
    });
    // ─── Client: List my servers ────────────────────────────────────────────────
    app.get('/api/servers', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const where = request.user.role === 'ADMIN'
            ? {}
            : { ownerId: request.user.id };
        const servers = await db_1.prisma.server.findMany({
            where,
            include: { owner: { select: { id: true, username: true } } },
            orderBy: { createdAt: 'desc' },
        });
        return reply.send({ ok: true, data: servers });
    });
    // ─── Client: Get single server ──────────────────────────────────────────────
    app.get('/api/servers/:id', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        const full = await db_1.prisma.server.findUnique({
            where: { id: request.params.id },
            include: { owner: { select: { id: true, username: true } } },
        });
        return reply.send({ ok: true, data: full });
    });
    // ─── Lifecycle: Start ───────────────────────────────────────────────────────
    app.post('/api/servers/:id/start', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            await processManager_1.processManager.start(request.params.id);
            await (0, auditLog_1.auditLog)(request.user.id, 'SERVER_STARTED', 'server', request.params.id);
            return reply.send({ ok: true, data: { status: 'STARTING' } });
        }
        catch (err) {
            return reply.status(400).send({ ok: false, error: err.message });
        }
    });
    // ─── Lifecycle: Stop ────────────────────────────────────────────────────────
    app.post('/api/servers/:id/stop', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            await processManager_1.processManager.stop(request.params.id);
            await (0, auditLog_1.auditLog)(request.user.id, 'SERVER_STOPPED', 'server', request.params.id);
            return reply.send({ ok: true, data: { status: 'STOPPING' } });
        }
        catch (err) {
            return reply.status(400).send({ ok: false, error: err.message });
        }
    });
    // ─── Lifecycle: Restart ─────────────────────────────────────────────────────
    app.post('/api/servers/:id/restart', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            await processManager_1.processManager.restart(request.params.id);
            await (0, auditLog_1.auditLog)(request.user.id, 'SERVER_RESTARTED', 'server', request.params.id);
            return reply.send({ ok: true, data: { status: 'STARTING' } });
        }
        catch (err) {
            return reply.status(400).send({ ok: false, error: err.message });
        }
    });
    // ─── Lifecycle: Kill ─────────────────────────────────────────────────────────
    app.post('/api/servers/:id/kill', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        await processManager_1.processManager.kill(request.params.id);
        await (0, auditLog_1.auditLog)(request.user.id, 'SERVER_KILLED', 'server', request.params.id);
        return reply.send({ ok: true, data: { status: 'STOPPED' } });
    });
    // ─── Stats ──────────────────────────────────────────────────────────────────
    app.get('/api/servers/:id/stats', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        const stats = await (0, monitor_1.getServerStats)(request.params.id);
        const diskBytes = (0, fileManager_1.getDiskUsage)(request.params.id);
        return reply.send({ ok: true, data: { ...stats, diskMb: Math.round(diskBytes / 1024 / 1024) } });
    });
}
//# sourceMappingURL=serverRoutes.js.map