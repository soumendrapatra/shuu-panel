"use strict";
/**
 * Package installation routes — safe structured installs only.
 * Never uses shell=true with user input.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.packageRoutes = packageRoutes;
const child_process_1 = require("child_process");
const authMiddleware_1 = require("../auth/authMiddleware");
const auditLog_1 = require("../audit/auditLog");
const db_1 = require("../db");
const pathSafety_1 = require("../security/pathSafety");
const fileManager_1 = require("../files/fileManager");
const shared_1 = require("@panel/shared");
async function verifyServerAccess(serverId, userId, role) {
    const server = await db_1.prisma.server.findUnique({ where: { id: serverId } });
    if (!server)
        return null;
    if (role !== 'ADMIN' && server.ownerId !== userId)
        return null;
    return server;
}
async function packageRoutes(app) {
    app.post('/api/servers/:id/packages/install', { preHandler: [authMiddleware_1.requireAuth] }, async (request, reply) => {
        const server = await verifyServerAccess(request.params.id, request.user.id, request.user.role);
        if (!server)
            return reply.status(404).send({ ok: false, error: 'Server not found' });
        const parsed = shared_1.InstallPackageSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.status(400).send({ ok: false, error: 'Validation error', details: parsed.error.issues });
        }
        const { runtime, packageName } = parsed.data;
        if (!(0, pathSafety_1.validatePackageName)(packageName)) {
            return reply.status(400).send({ ok: false, error: 'Invalid package name' });
        }
        const cwd = (0, fileManager_1.getServerRoot)(request.params.id);
        // Build the command safely — NEVER use shell: true with packageName
        let executable;
        let args;
        if (runtime === 'nodejs') {
            executable = 'npm';
            args = ['install', packageName];
        }
        else if (runtime === 'python') {
            executable = 'python3';
            args = ['-m', 'pip', 'install', packageName];
        }
        else {
            return reply.status(400).send({ ok: false, error: 'Unsupported runtime for package install' });
        }
        await (0, auditLog_1.auditLog)(request.user.id, 'PACKAGE_INSTALLED', 'server', request.params.id, {
            runtime,
            packageName,
        });
        // Run installation and collect output
        const output = await new Promise((resolve, reject) => {
            const child = (0, child_process_1.spawn)(executable, args, {
                cwd,
                shell: false,
                stdio: ['ignore', 'pipe', 'pipe'],
                env: { ...process.env },
            });
            let out = '';
            child.stdout?.on('data', (d) => { out += d.toString(); });
            child.stderr?.on('data', (d) => { out += d.toString(); });
            child.on('close', (code) => {
                if (code === 0)
                    resolve(out);
                else
                    reject(new Error(`Install failed (exit ${code}):\n${out}`));
            });
            child.on('error', reject);
            // Timeout after 5 minutes
            setTimeout(() => {
                child.kill('SIGKILL');
                reject(new Error('Installation timed out'));
            }, 5 * 60 * 1000);
        });
        return reply.send({ ok: true, data: { output } });
    });
}
//# sourceMappingURL=packageRoutes.js.map