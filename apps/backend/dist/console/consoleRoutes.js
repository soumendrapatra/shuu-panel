"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.consoleRoutes = consoleRoutes;
const authService_1 = require("../auth/authService");
const db_1 = require("../db");
const processManager_1 = require("../process-manager/processManager");
async function consoleRoutes(app) {
    app.get('/ws/servers/:id/console', { websocket: true }, async (connection, request) => {
        const serverId = request.params.id;
        const socket = connection.socket || connection;
        // ─── Authenticate via cookie ──────────────────────────────────────────
        const cookies = parseCookies(request.headers.cookie || '');
        const sessionId = cookies['session-id'];
        if (!sessionId) {
            socket.send(JSON.stringify({ type: 'error', message: 'Not authenticated' }));
            socket.close(4001, 'Not authenticated');
            return;
        }
        const session = await (0, authService_1.getSession)(sessionId);
        if (!session) {
            socket.send(JSON.stringify({ type: 'error', message: 'Session invalid or expired' }));
            socket.close(4001, 'Session invalid');
            return;
        }
        const user = session.user;
        // ─── Verify ownership ─────────────────────────────────────────────────
        const server = await db_1.prisma.server.findUnique({ where: { id: serverId } });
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
        const buffer = processManager_1.processManager.getLogBuffer(serverId);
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
        function onOutput(event) {
            if (event.serverId !== serverId)
                return;
            if (socket.readyState !== socket.OPEN)
                return;
            socket.send(JSON.stringify({
                type: event.type,
                data: event.data,
                timestamp: event.timestamp,
            }));
        }
        function onStatus(event) {
            if (event.serverId !== serverId)
                return;
            if (socket.readyState !== socket.OPEN)
                return;
            socket.send(JSON.stringify({
                type: 'status',
                status: event.status,
                exitCode: event.exitCode,
                signal: event.signal,
            }));
        }
        processManager_1.processManager.on('output', onOutput);
        processManager_1.processManager.on('status', onStatus);
        // ─── Handle client messages (stdin) ───────────────────────────────────
        socket.on('message', (rawData) => {
            try {
                const msg = JSON.parse(rawData.toString());
                if (msg.type === 'stdin' && typeof msg.data === 'string') {
                    const sent = processManager_1.processManager.sendInput(serverId, msg.data);
                    if (!sent) {
                        socket.send(JSON.stringify({ type: 'error', message: 'Server is not running' }));
                    }
                }
                else if (msg.type === 'ping') {
                    socket.send(JSON.stringify({ type: 'pong' }));
                }
            }
            catch {
                // Ignore malformed messages
            }
        });
        // ─── Cleanup on disconnect ────────────────────────────────────────────
        socket.on('close', () => {
            processManager_1.processManager.off('output', onOutput);
            processManager_1.processManager.off('status', onStatus);
        });
        socket.on('error', () => {
            processManager_1.processManager.off('output', onOutput);
            processManager_1.processManager.off('status', onStatus);
        });
    });
}
// ─── Utility ─────────────────────────────────────────────────────────────────
function parseCookies(cookieHeader) {
    const cookies = {};
    for (const part of cookieHeader.split(';')) {
        const [key, ...rest] = part.trim().split('=');
        if (key)
            cookies[key.trim()] = decodeURIComponent(rest.join('=').trim());
    }
    return cookies;
}
//# sourceMappingURL=consoleRoutes.js.map