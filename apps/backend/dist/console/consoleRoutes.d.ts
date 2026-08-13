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
export declare function consoleRoutes(app: FastifyInstance): Promise<void>;
//# sourceMappingURL=consoleRoutes.d.ts.map