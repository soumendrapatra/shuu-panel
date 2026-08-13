"use strict";
/**
 * Main backend entry point — Fastify application.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
require("dotenv/config");
const fastify_1 = __importDefault(require("fastify"));
const cookie_1 = __importDefault(require("@fastify/cookie"));
const cors_1 = __importDefault(require("@fastify/cors"));
const helmet_1 = __importDefault(require("@fastify/helmet"));
const multipart_1 = __importDefault(require("@fastify/multipart"));
const rate_limit_1 = __importDefault(require("@fastify/rate-limit"));
const static_1 = __importDefault(require("@fastify/static"));
const websocket_1 = __importDefault(require("@fastify/websocket"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const config_1 = require("./config");
const db_1 = require("./db");
const processManager_1 = require("./process-manager/processManager");
const capabilities_1 = require("./resources/capabilities");
const authService_1 = require("./auth/authService");
// Routes
const authRoutes_1 = require("./auth/authRoutes");
const userRoutes_1 = require("./users/userRoutes");
const serverRoutes_1 = require("./servers/serverRoutes");
const fileRoutes_1 = require("./files/fileRoutes");
const packageRoutes_1 = require("./servers/packageRoutes");
const consoleRoutes_1 = require("./console/consoleRoutes");
const adminRoutes_1 = require("./routes/adminRoutes");
const csrf_1 = require("./security/csrf");
async function createApp(opts = {}) {
    // ─── Ensure directories ──────────────────────────────────────────────────
    (0, config_1.ensureDirectories)();
    // ─── Create Fastify instance ──────────────────────────────────────────────
    const app = (0, fastify_1.default)({
        logger: opts.logger !== undefined ? opts.logger : {
            level: config_1.config.isProduction ? 'warn' : 'info',
        },
        trustProxy: true,
        bodyLimit: 10 * 1024 * 1024, // 10MB body limit (uploads use multipart separately)
    });
    // ─── Security headers ─────────────────────────────────────────────────────
    await app.register(helmet_1.default, {
        contentSecurityPolicy: config_1.config.isProduction
            ? undefined
            : false, // relax CSP in dev so Vite HMR works
        crossOriginEmbedderPolicy: false,
    });
    // ─── CORS ─────────────────────────────────────────────────────────────────
    await app.register(cors_1.default, {
        origin: config_1.config.corsOrigin,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Authorization'],
    });
    // ─── Cookies ─────────────────────────────────────────────────────────────
    await app.register(cookie_1.default, {
        secret: config_1.config.sessionSecret,
    });
    // ─── Rate limiting ────────────────────────────────────────────────────────
    await app.register(rate_limit_1.default, {
        max: 200,
        timeWindow: '1 minute',
        skipOnError: false,
        keyGenerator: (req) => req.ip,
    });
    // ─── CSRF Double Submit Verification (Global Hook) ────────────────────────
    app.addHook('preHandler', csrf_1.csrfVerify);
    // ─── Multipart (file uploads) ─────────────────────────────────────────────
    await app.register(multipart_1.default, {
        limits: {
            fileSize: config_1.config.maxUploadMb * 1024 * 1024,
            files: 20,
        },
    });
    // ─── WebSocket ────────────────────────────────────────────────────────────
    await app.register(websocket_1.default);
    // ─── Static files (production frontend) ──────────────────────────────────
    const frontendDist = path_1.default.join(__dirname, '../../frontend/dist');
    if (fs_1.default.existsSync(frontendDist)) {
        await app.register(static_1.default, {
            root: frontendDist,
            prefix: '/',
            decorateReply: false,
        });
        // SPA fallback — serve index.html for all non-API routes
        app.setNotFoundHandler(async (request, reply) => {
            if (request.url.startsWith('/api') || request.url.startsWith('/ws')) {
                return reply.status(404).send({ ok: false, error: 'Not found' });
            }
            return reply.sendFile('index.html', frontendDist);
        });
    }
    // ─── Register routes ──────────────────────────────────────────────────────
    await app.register(authRoutes_1.authRoutes);
    await app.register(userRoutes_1.userRoutes);
    await app.register(serverRoutes_1.serverRoutes);
    await app.register(fileRoutes_1.fileRoutes);
    await app.register(packageRoutes_1.packageRoutes);
    await app.register(consoleRoutes_1.consoleRoutes);
    await app.register(adminRoutes_1.adminRoutes);
    // ─── Health check ─────────────────────────────────────────────────────────
    app.get('/api/health', async (_req, reply) => {
        return reply.send({ ok: true, data: { status: 'healthy', version: '1.0.0' } });
    });
    return app;
}
async function bootstrap() {
    const app = await createApp();
    // ─── Startup tasks ────────────────────────────────────────────────────────
    // Detect capabilities and warn
    const capabilities = (0, capabilities_1.detectCapabilities)();
    if (!capabilities.hardLimitsEnforceable) {
        app.log.warn('Hard resource limits are NOT enforceable in this environment.');
        capabilities.warnings.forEach((w) => app.log.warn(w));
    }
    // Sync process states (in case of unclean shutdown)
    await processManager_1.processManager.syncOnStartup();
    // Periodic session cleanup (every 30 minutes)
    setInterval(async () => {
        try {
            await (0, authService_1.cleanupExpiredSessions)();
        }
        catch (err) {
            app.log.error(err, 'Session cleanup error');
        }
    }, 30 * 60 * 1000);
    // ─── Start server ─────────────────────────────────────────────────────────
    try {
        await app.listen({ port: config_1.config.port, host: config_1.config.host });
        console.log(`\n🚀 Hosting Panel running at http://${config_1.config.host}:${config_1.config.port}`);
        console.log(`   Environment: ${config_1.config.nodeEnv}`);
        console.log(`   Server root: ${config_1.config.serverRoot}`);
        console.log(`   Port range:  ${config_1.config.portRangeStart}–${config_1.config.portRangeEnd}`);
        if (!capabilities.hardLimitsEnforceable) {
            console.log('\n⚠️  Hard resource limits unavailable in this environment.');
        }
        console.log('');
    }
    catch (err) {
        app.log.error(err);
        await db_1.prisma.$disconnect();
        process.exit(1);
    }
    // ─── Graceful shutdown ────────────────────────────────────────────────────
    const shutdown = async (signal) => {
        console.log(`\n[panel] Received ${signal}, shutting down gracefully...`);
        // Stop all running servers
        const running = processManager_1.processManager.getRunningServers();
        for (const sid of running) {
            console.log(`[panel] Stopping server ${sid}...`);
            await processManager_1.processManager.stop(sid).catch(() => { });
        }
        await app.close();
        await db_1.prisma.$disconnect();
        console.log('[panel] Shutdown complete.');
        process.exit(0);
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}
if (process.env.NODE_ENV !== 'test') {
    bootstrap().catch((err) => {
        console.error('Failed to start:', err);
        process.exit(1);
    });
}
//# sourceMappingURL=index.js.map