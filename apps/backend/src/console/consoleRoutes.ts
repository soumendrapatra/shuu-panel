/**
 * Console WebSocket handler.
 *
 * WebSocket endpoint: /ws/servers/:id/console
 *
 * - Authenticates via session cookie
 * - Streams stdout/stderr from the running process
 * - Relays stdin from client to process
 * - Sends historical log buffer on connect
 * - Notifies on status changes
 */

import type { FastifyInstance } from 'fastify';
import type { FastifyRequest } from 'fastify';
import { getSession } from '../auth/authService';
import { prisma } from '../db';
import { processManager } from '../process-manager/processManager';

interface WsMessage {
  type: string;
  data?: string;
}

interface WsConnection {
  socket: {
    readyState: number;
    OPEN: number;
    send: (data: string) => void;
    on: (event: string, handler: (...args: any[]) => void) => void;
    close: (code?: number, reason?: string) => void;
  };
}

export async function consoleRoutes(app: FastifyInstance) {
  app.get<{ Params: { id: string } }>(
    '/ws/servers/:id/console',
    { websocket: true },
    async (connection: any, request: FastifyRequest) => {
      const serverId = (request.params as { id: string }).id;
      const socket = connection.socket || connection;

      // ─── Authenticate via cookie ──────────────────────────────────────────
      const cookies = parseCookies(request.headers.cookie || '');
      const sessionId = cookies['session-id'];

      if (!sessionId) {
        socket.send(JSON.stringify({ type: 'error', message: 'Not authenticated' }));
        socket.close(4001, 'Not authenticated');
        return;
      }

      const session = await getSession(sessionId);
      if (!session) {
        socket.send(JSON.stringify({ type: 'error', message: 'Session invalid or expired' }));
        socket.close(4001, 'Session invalid');
        return;
      }

      const user = session.user;

      // ─── Verify ownership ─────────────────────────────────────────────────
      const server = await prisma.server.findUnique({ where: { id: serverId } });
      if (!server) {
        socket.send(JSON.stringify({ type: 'error', message: 'Server not found' }));
        socket.close(4004, 'Server not found');
        return;
      }

      if (user.role !== 'ADMIN' && server.ownerId !== user.id) {
        socket.send(JSON.stringify({ type: 'error', message: 'Access denied' }));
        socket.close(4003, 'Forbidden');
        return;
      }

      // ─── Send connection confirmation ─────────────────────────────────────
      socket.send(JSON.stringify({
        type: 'connected',
        serverId,
        serverName: server.name,
        status: server.status,
      }));

      // ─── Replay log buffer ────────────────────────────────────────────────
      const buffer = processManager.getLogBuffer(serverId);
      for (const entry of buffer) {
        if (socket.readyState === socket.OPEN) {
          socket.send(JSON.stringify({
            type: entry.type,
            data: entry.data,
            timestamp: entry.timestamp,
          }));
        }
      }

      // ─── Subscribe to process output ──────────────────────────────────────
      function onOutput(event: { serverId: string; type: 'stdout' | 'stderr'; data: string; timestamp: string }) {
        if (event.serverId !== serverId) return;
        if (socket.readyState !== socket.OPEN) return;
        socket.send(JSON.stringify({
          type: event.type,
          data: event.data,
          timestamp: event.timestamp,
        }));
      }

      function onStatus(event: { serverId: string; status: string; exitCode?: number | null; signal?: string | null }) {
        if (event.serverId !== serverId) return;
        if (socket.readyState !== socket.OPEN) return;
        socket.send(JSON.stringify({
          type: 'status',
          status: event.status,
          exitCode: event.exitCode,
          signal: event.signal,
        }));
      }

      processManager.on('output', onOutput);
      processManager.on('status', onStatus);

      // ─── Handle client messages (stdin) ───────────────────────────────────
      socket.on('message', (rawData: Buffer | string) => {
        try {
          const msg: WsMessage = JSON.parse(rawData.toString());

          if (msg.type === 'stdin' && typeof msg.data === 'string') {
            const sent = processManager.sendInput(serverId, msg.data);
            if (!sent) {
              socket.send(JSON.stringify({ type: 'error', message: 'Server is not running' }));
            }
          } else if (msg.type === 'ping') {
            socket.send(JSON.stringify({ type: 'pong' }));
          }
        } catch {
          // Ignore malformed messages
        }
      });

      // ─── Cleanup on disconnect ────────────────────────────────────────────
      socket.on('close', () => {
        processManager.off('output', onOutput);
        processManager.off('status', onStatus);
      });

      socket.on('error', () => {
        processManager.off('output', onOutput);
        processManager.off('status', onStatus);
      });
    }
  );
}

// ─── Utility ─────────────────────────────────────────────────────────────────

function parseCookies(cookieHeader: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key) cookies[key.trim()] = decodeURIComponent(rest.join('=').trim());
  }
  return cookies;
}
