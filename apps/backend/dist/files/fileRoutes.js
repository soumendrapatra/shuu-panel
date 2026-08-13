"use strict";
/**
 * File manager routes — list, upload, download, create, delete, rename, edit.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.fileRoutes = fileRoutes;
const authMiddleware_1 = require("../auth/authMiddleware");
const auditLog_1 = require("../audit/auditLog");
const db_1 = require("../db");
const fm = __importStar(require("../files/fileManager"));
const config_1 = require("../config");
const pathSafety_1 = require("../security/pathSafety");
async function verifyServerAccess(serverId, userId, role) {
    const server = await db_1.prisma.server.findUnique({ where: { id: serverId } });
    if (!server)
        return null;
    if (role !== 'ADMIN' && server.ownerId !== userId)
        return null;
    return server;
}
async function fileRoutes(app) {
    // ─── List directory ─────────────────────────────────────────────────────────
    app.get('/api/servers/:id/files', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            const files = await fm.listDirectory(request.params.id, request.query.path || '.');
            return reply.send({ ok: true, data: files });
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
    // ─── Read file ──────────────────────────────────────────────────────────────
    app.get('/api/servers/:id/files/read', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            const content = await fm.readFile(request.params.id, request.query.path);
            return reply.send({ ok: true, data: { content } });
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
    // ─── Write/edit file ────────────────────────────────────────────────────────
    app.put('/api/servers/:id/files', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        const { path: filePath, content } = request.body || {};
        if (!filePath || content === undefined) {
            return reply.status(400).send({ ok: false, error: 'path and content required' });
        }
        try {
            await fm.writeFile(request.params.id, filePath, content);
            return reply.send({ ok: true, data: null });
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
    // ─── Create file ────────────────────────────────────────────────────────────
    app.post('/api/servers/:id/files/create', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            await fm.createFile(request.params.id, request.body.path);
            return reply.status(201).send({ ok: true, data: null });
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
    // ─── Create directory ───────────────────────────────────────────────────────
    app.post('/api/servers/:id/files/mkdir', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            await fm.createDirectory(request.params.id, request.body.path);
            return reply.status(201).send({ ok: true, data: null });
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
    // ─── Delete file/directory ──────────────────────────────────────────────────
    app.delete('/api/servers/:id/files', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            await fm.deletePath(request.params.id, request.query.path);
            await (0, auditLog_1.auditLog)(request.user.id, 'FILE_DELETED', 'server', request.params.id, { path: request.query.path });
            return reply.send({ ok: true, data: null });
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
    // ─── Rename ─────────────────────────────────────────────────────────────────
    app.post('/api/servers/:id/files/rename', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        const { oldPath, newPath } = request.body || {};
        if (!oldPath || !newPath)
            return reply.status(400).send({ ok: false, error: 'oldPath and newPath required' });
        try {
            await fm.renamePath(request.params.id, oldPath, newPath);
            await (0, auditLog_1.auditLog)(request.user.id, 'FILE_RENAMED', 'server', request.params.id, { oldPath, newPath });
            return reply.send({ ok: true, data: null });
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
    // ─── Download ───────────────────────────────────────────────────────────────
    app.get('/api/servers/:id/files/download', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        try {
            const absPath = fm.resolveForDownload(request.params.id, request.query.path);
            const filename = absPath.split('/').pop() || 'download';
            reply.header('Content-Disposition', `attachment; filename="${filename}"`);
            return reply.sendFile(filename, absPath.replace(filename, ''));
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
    // ─── Upload ─────────────────────────────────────────────────────────────────
    app.post('/api/servers/:id/files/upload', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        const MAX_BYTES = config_1.config.maxUploadMb * 1024 * 1024;
        const uploadedFiles = [];
        try {
            const parts = request.parts({ limits: { fileSize: MAX_BYTES } });
            for await (const part of parts) {
                if (part.type !== 'file')
                    continue;
                const file = part;
                const chunks = [];
                for await (const chunk of file.file) {
                    chunks.push(chunk);
                }
                const buffer = Buffer.concat(chunks);
                await fm.saveUpload(request.params.id, request.query.dir || '.', file.filename, buffer);
                uploadedFiles.push(file.filename);
                await (0, auditLog_1.auditLog)(request.user.id, 'FILE_UPLOADED', 'server', request.params.id, {
                    filename: file.filename,
                    size: buffer.length,
                });
            }
            return reply.send({ ok: true, data: { uploaded: uploadedFiles } });
        }
        catch (err) {
            if (err instanceof pathSafety_1.ForbiddenPathError)
                return reply.status(403).send({ ok: false, error: err.message });
            return reply.status(500).send({ ok: false, error: err.message });
        }
    });
}
//# sourceMappingURL=fileRoutes.js.map