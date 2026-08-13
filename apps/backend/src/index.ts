/**
 * Main backend entry point — Fastify application.
 */

import 'dotenv/config';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyMultipart from '@fastify/multipart';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import path from 'path';
import fs from 'fs';

import { config, ensureDirectories } from './config';
import { prisma } from './db';
import { processManager } from './process-manager/processManager';
import { detectCapabilities } from './resources/capabilities';
import { cleanupExpiredSessions } from './auth/authService';

// Routes
import { authRoutes } from './auth/authRoutes';
import { userRoutes } from './users/userRoutes';
import { serverRoutes } from './servers/serverRoutes';
import { fileRoutes } from './files/fileRoutes';
import { packageRoutes } from './servers/packageRoutes';
import { consoleRoutes } from './console/consoleRoutes';
import { adminRoutes } from './routes/adminRoutes';

import { csrfVerify } from './security/csrf';

export async function createApp(opts: { logger?: boolean } = {}) {
  // ─── Ensure directories ──────────────────────────────────────────────────
  ensureDirectories();

  // ─── Create Fastify instance ──────────────────────────────────────────────
  const app = Fastify({
    logger: opts.logger !== undefined ? opts.logger : {
      level: config.isProduction ? 'warn' : 'info',
    },
    trustProxy: true,
    bodyLimit: 10 * 1024 * 1024, // 10MB body limit (uploads use multipart separately)
  });

  // ─── Security headers ─────────────────────────────────────────────────────
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: config.isProduction
      ? undefined
      : false, // relax CSP in dev so Vite HMR works
    crossOriginEmbedderPolicy: false,
  });

  // ─── CORS ─────────────────────────────────────────────────────────────────
  await app.register(fastifyCors, {
    origin: config.corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Authorization'],
  });

  // ─── Cookies ─────────────────────────────────────────────────────────────
  await app.register(fastifyCookie, {
    secret: config.sessionSecret,
  });

  // ─── Rate limiting ────────────────────────────────────────────────────────
  await app.register(fastifyRateLimit, {
    max: 200,
    timeWindow: '1 minute',
    skipOnError: false,
    keyGenerator: (req) => req.ip,
  });

  // ─── CSRF Double Submit Verification (Global Hook) ────────────────────────
  app.addHook('preHandler', csrfVerify);

  // ─── Multipart (file uploads) ─────────────────────────────────────────────
  await app.register(fastifyMultipart, {
    limits: {
      fileSize: config.maxUploadMb * 1024 * 1024,
      files: 20,
    },
  });

  // ─── WebSocket ────────────────────────────────────────────────────────────
  await app.register(fastifyWebsocket);

  // ─── Static files (production frontend) ──────────────────────────────────
  const frontendDist = path.join(__dirname, '../../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    await app.register(fastifyStatic, {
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
  await app.register(authRoutes);
  await app.register(userRoutes);
  await app.register(serverRoutes);
  await app.register(fileRoutes);
  await app.register(packageRoutes);
  await app.register(consoleRoutes);
  await app.register(adminRoutes);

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
  const capabilities = detectCapabilities();
  if (!capabilities.hardLimitsEnforceable) {
    app.log.warn('Hard resource limits are NOT enforceable in this environment.');
    capabilities.warnings.forEach((w) => app.log.warn(w));
  }

  // Sync process states (in case of unclean shutdown)
  await processManager.syncOnStartup();

  // Periodic session cleanup (every 30 minutes)
  setInterval(async () => {
    try {
      await cleanupExpiredSessions();
    } catch (err) {
      app.log.error(err as any, 'Session cleanup error');
    }
  }, 30 * 60 * 1000);

  // ─── Start server ─────────────────────────────────────────────────────────
  try {
    await app.listen({ port: config.port, host: config.host });
    console.log(`\n🚀 Hosting Panel running at http://${config.host}:${config.port}`);
    console.log(`   Environment: ${config.nodeEnv}`);
    console.log(`   Server root: ${config.serverRoot}`);
    console.log(`   Port range:  ${config.portRangeStart}–${config.portRangeEnd}`);
    if (!capabilities.hardLimitsEnforceable) {
      console.log('\n⚠️  Hard resource limits unavailable in this environment.');
    }
    console.log('');
  } catch (err) {
    app.log.error(err);
    await prisma.$disconnect();
    process.exit(1);
  }

  // ─── Graceful shutdown ────────────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    console.log(`\n[panel] Received ${signal}, shutting down gracefully...`);

    // Stop all running servers
    const running = processManager.getRunningServers();
    for (const sid of running) {
      console.log(`[panel] Stopping server ${sid}...`);
      await processManager.stop(sid).catch(() => {});
    }

    await app.close();
    await prisma.$disconnect();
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
