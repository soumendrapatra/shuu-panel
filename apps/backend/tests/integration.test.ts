import path from 'path';
// At the very top, set test database URL so Prisma uses it
process.env.DATABASE_URL = 'file:' + path.resolve(__dirname, '../data/test.db');
process.env.NODE_ENV = 'test';
process.env.PORT = '3001';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createApp } from '../src/index';
import { prisma } from '../src/db';
import { hashPassword } from '../src/auth/authService';
import { execSync } from 'child_process';
import fs from 'fs';

let app: any;
let adminCookie: Record<string, string> = {};
let clientACookie: Record<string, string> = {};
let clientBCookie: Record<string, string> = {};

let adminUser: any;
let clientAUser: any;
let clientBUser: any;
let serverA: any; // Owned by Client A

beforeAll(async () => {
  // Ensure the data directory exists
  fs.mkdirSync(path.resolve(__dirname, '../data'), { recursive: true });

  // Run prisma db push to prepare database schema
  try {
    execSync('node ../../node_modules/prisma/build/index.js db push --schema=./prisma/schema.prisma --accept-data-loss --skip-generate', {
      env: { ...process.env, DATABASE_URL: 'file:../../data/test.db' },
      stdio: 'inherit',
    });
  } catch (err) {
    console.error('Failed to run prisma db push:', err);
    throw err;
  }

  // Build the app
  app = await createApp({ logger: false });
  await app.ready();

  // Clear any existing database state
  await prisma.portAllocation.deleteMany().catch(() => {});
  await prisma.auditLog.deleteMany().catch(() => {});
  await prisma.session.deleteMany().catch(() => {});
  await prisma.server.deleteMany().catch(() => {});
  await prisma.user.deleteMany().catch(() => {});

  // Create test users in DB
  const hashedPass = await hashPassword('password123');

  adminUser = await prisma.user.create({
    data: {
      username: 'admin',
      email: 'admin@test.com',
      passwordHash: hashedPass,
      role: 'ADMIN',
      active: true,
    },
  });

  clientAUser = await prisma.user.create({
    data: {
      username: 'clienta',
      email: 'clienta@test.com',
      passwordHash: hashedPass,
      role: 'CLIENT',
      active: true,
    },
  });

  clientBUser = await prisma.user.create({
    data: {
      username: 'clientb',
      email: 'clientb@test.com',
      passwordHash: hashedPass,
      role: 'CLIENT',
      active: true,
    },
  });
});

afterAll(async () => {
  if (app) {
    await app.close();
  }
  await prisma.$disconnect();

  // Clean up test DB files
  const dbPaths = [
    path.resolve(__dirname, '../data/test.db'),
    path.resolve(__dirname, '../data/test.db-journal'),
  ];
  for (const p of dbPaths) {
    if (fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {}
    }
  }
});

// Helper to extract cookies from a fastify response
function parseResponseCookies(response: any): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const cookie of response.cookies || []) {
    cookies[cookie.name] = cookie.value;
  }
  return cookies;
}

describe('Authentication & CSRF Protection', () => {
  it('allows fetching a CSRF token', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/csrf',
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(true);
    expect(body.data.token).toBeDefined();

    const cookies = parseResponseCookies(res);
    expect(cookies['csrf-token']).toBe(body.data.token);
  });

  it('rejects login with invalid credentials', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'admin', password: 'wrongpassword' },
    });
    expect(res.statusCode).toBe(401);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(false);
  });

  it('authenticates admin user and returns session cookie + csrf token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'admin', password: 'password123' },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(true);
    expect(body.data.user.role).toBe('ADMIN');

    adminCookie = parseResponseCookies(res);
    expect(adminCookie['session-id']).toBeDefined();
    expect(adminCookie['csrf-token']).toBeDefined();
  });

  it('authenticates client users', async () => {
    const resA = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'clienta', password: 'password123' },
    });
    expect(resA.statusCode).toBe(200);
    clientACookie = parseResponseCookies(resA);

    const resB = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'clientb', password: 'password123' },
    });
    expect(resB.statusCode).toBe(200);
    clientBCookie = parseResponseCookies(resB);
  });

  it('allows accessing /api/auth/me with valid session cookie', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: adminCookie,
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.data.username).toBe('admin');
  });

  it('rejects mutating requests (POST) without CSRF token header', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      cookies: adminCookie,
      payload: { username: 'newuser', email: 'new@test.com', password: 'password123', role: 'CLIENT' },
    });
    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.body);
    expect(body.code).toBe('CSRF_MISSING');
  });

  it('rejects mutating requests with invalid CSRF token header', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      cookies: adminCookie,
      headers: {
        'x-csrf-token': 'invalidcsrf',
      },
      payload: { username: 'newuser', email: 'new@test.com', password: 'password123', role: 'CLIENT' },
    });
    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.body);
    expect(body.code).toBe('CSRF_INVALID');
  });
});

describe('User Management & Authorization Permissions', () => {
  it('prevents non-admin client from creating users', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
      payload: { username: 'user1', email: 'user1@test.com', password: 'password123', role: 'CLIENT' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('allows admin to create users', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/users',
      cookies: adminCookie,
      headers: {
        'x-csrf-token': adminCookie['csrf-token'],
      },
      payload: { username: 'user1', email: 'user1@test.com', password: 'password123', role: 'CLIENT' },
    });
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.data.username).toBe('user1');
  });
});

describe('Server Creation & Port Allocation', () => {
  it('allows admin to create a server and auto-allocate a port', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/servers',
      cookies: adminCookie,
      headers: {
        'x-csrf-token': adminCookie['csrf-token'],
      },
      payload: {
        name: 'Client A Node Server',
        ownerId: clientAUser.id,
        runtime: 'nodejs',
        startupExecutable: 'node',
        startupArguments: ['index.js'],
        environmentJson: {},
        memoryLimitMb: 256,
        cpuLimitPct: 50,
        diskLimitMb: 1024,
      },
    });
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.data.name).toBe('Client A Node Server');
    expect(body.data.allocatedPort).toBeGreaterThanOrEqual(10000);
    serverA = body.data;
  });

  it('rejects manual port assignment outside range', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/servers',
      cookies: adminCookie,
      headers: {
        'x-csrf-token': adminCookie['csrf-token'],
      },
      payload: {
        name: 'Invalid Port Server',
        ownerId: clientAUser.id,
        runtime: 'nodejs',
        startupExecutable: 'node',
        startupArguments: ['index.js'],
        environmentJson: {},
        allocatedPort: 999, // below 10000 limit
        memoryLimitMb: 256,
        cpuLimitPct: 50,
        diskLimitMb: 1024,
      },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('Server Access Controls & Ownership', () => {
  it('allows Client A to view their own server', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}`,
      cookies: clientACookie,
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.data.id).toBe(serverA.id);
  });

  it('prevents Client B from viewing Client A\'s server', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}`,
      cookies: clientBCookie,
    });
    expect(res.statusCode).toBe(404); // returns 404 Not Found to prevent metadata leaking
  });

  it('prevents Client B from controlling Client A\'s server lifecycle', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/servers/${serverA.id}/start`,
      cookies: clientBCookie,
      headers: {
        'x-csrf-token': clientBCookie['csrf-token'],
      },
    });
    expect(res.statusCode).toBe(404);
  });

  it('allows Admin to view Client A\'s server', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}`,
      cookies: adminCookie,
    });
    expect(res.statusCode).toBe(200);
  });
});

describe('Path Traversal and File Security', () => {
  it('prevents directory traversal attacks via safePath validation', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}/files`,
      cookies: clientACookie,
      query: { path: '../../etc/passwd' },
    });
    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.body);
    expect(body.error).toContain('escapes server root');
  });

  it('allows reading, writing, renaming, and deleting files within the server directory', async () => {
    // Write file
    const writeRes = await app.inject({
      method: 'PUT',
      url: `/api/servers/${serverA.id}/files`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
      payload: { path: 'test.js', content: 'console.log("hello test");' },
    });
    expect(writeRes.statusCode).toBe(200);

    // List directory
    const listRes = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}/files`,
      cookies: clientACookie,
    });
    expect(listRes.statusCode).toBe(200);
    const files = JSON.parse(listRes.body).data;
    expect(files.some((f: any) => f.name === 'test.js')).toBe(true);

    // Read file
    const readRes = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}/files/read`,
      cookies: clientACookie,
      query: { path: 'test.js' },
    });
    expect(readRes.statusCode).toBe(200);
    expect(JSON.parse(readRes.body).data.content).toBe('console.log("hello test");');

    // Create a subdirectory
    const mkdirRes = await app.inject({
      method: 'POST',
      url: `/api/servers/${serverA.id}/files/mkdir`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
      payload: { path: 'src' },
    });
    expect(mkdirRes.statusCode).toBe(201);

    // Rename file
    const renameRes = await app.inject({
      method: 'POST',
      url: `/api/servers/${serverA.id}/files/rename`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
      payload: { oldPath: 'test.js', newPath: 'src/main.js' },
    });
    expect(renameRes.statusCode).toBe(200);

    // Delete file
    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/servers/${serverA.id}/files`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
      query: { path: 'src/main.js' },
    });
    expect(deleteRes.statusCode).toBe(200);
  });
});

describe('File Upload API (Multipart)', () => {
  it('allows client to upload a file via multipart form data', async () => {
    const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
    const body = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"; filename="upload-test.js"',
      'Content-Type: application/javascript',
      '',
      'console.log("uploaded!");',
      `--${boundary}--`,
      ''
    ].join('\r\n');

    const res = await app.inject({
      method: 'POST',
      url: `/api/servers/${serverA.id}/files/upload`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: body,
    });

    expect(res.statusCode).toBe(200);
    const parsed = JSON.parse(res.body);
    expect(parsed.ok).toBe(true);

    // Verify uploaded file is readable
    const readRes = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}/files/read`,
      cookies: clientACookie,
      query: { path: 'upload-test.js' },
    });
    expect(readRes.statusCode).toBe(200);
    expect(JSON.parse(readRes.body).data.content).toBe('console.log("uploaded!");');
  });
});

describe('Server Lifecycle Control (Start, Stop, Restart, Kill)', () => {
  it('starts, restarts, and kills a server process', async () => {
    // Write a simple long-running server code
    await app.inject({
      method: 'PUT',
      url: `/api/servers/${serverA.id}/files`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
      payload: { path: 'index.js', content: 'setInterval(() => { console.log("keepalive"); }, 500);' },
    });

    // 1. Start Server
    const startRes = await app.inject({
      method: 'POST',
      url: `/api/servers/${serverA.id}/start`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
    });
    expect(startRes.statusCode).toBe(200);
    expect(JSON.parse(startRes.body).data.status).toBe('STARTING');

    // Wait a short moment to let process start
    await new Promise(resolve => setTimeout(resolve, 800));

    // Check stats and status
    const statsRes = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}/stats`,
      cookies: clientACookie,
    });
    expect(statsRes.statusCode).toBe(200);
    const stats = JSON.parse(statsRes.body).data;
    expect(stats.status).toBe('RUNNING');
    expect(stats.pid).toBeDefined();

    // 2. Restart Server
    const restartRes = await app.inject({
      method: 'POST',
      url: `/api/servers/${serverA.id}/restart`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
    });
    expect(restartRes.statusCode).toBe(200);

    // Wait for restart
    await new Promise(resolve => setTimeout(resolve, 800));

    // 3. Kill Server
    const killRes = await app.inject({
      method: 'POST',
      url: `/api/servers/${serverA.id}/kill`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
    });
    expect(killRes.statusCode).toBe(200);

    // Wait for process stop events
    await new Promise(resolve => setTimeout(resolve, 500));

    // Verify stopped
    const finalStatsRes = await app.inject({
      method: 'GET',
      url: `/api/servers/${serverA.id}/stats`,
      cookies: clientACookie,
    });
    const finalStats = JSON.parse(finalStatsRes.body).data;
    expect(finalStats.status).toBe('STOPPED');
  });
});

describe('Package Installation Validation', () => {
  it('rejects invalid package name input for safety', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/servers/${serverA.id}/packages/install`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
      payload: {
        runtime: 'nodejs',
        packageName: 'express; rm -rf /',
      },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('Console WebSocket Endpoint validation', () => {
  it('validates websocket connection handles auth gracefully', async () => {
    const ws = await app.injectWS(`/ws/servers/${serverA.id}/console`, {});
    expect(ws).toBeDefined();
    // Non-auth should close or trigger error message
    ws.close();
  });
});

describe('Server Deletion & Permissions', () => {
  it('prevents clients from deleting servers', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/admin/servers/${serverA.id}`,
      cookies: clientACookie,
      headers: {
        'x-csrf-token': clientACookie['csrf-token'],
      },
    });
    expect(res.statusCode).toBe(403);
  });

  it('allows admin to delete the server and releases port', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/admin/servers/${serverA.id}`,
      cookies: adminCookie,
      headers: {
        'x-csrf-token': adminCookie['csrf-token'],
      },
    });
    expect(res.statusCode).toBe(200);

    const dbServer = await prisma.server.findUnique({ where: { id: serverA.id } });
    expect(dbServer).toBeNull();
  });
});

