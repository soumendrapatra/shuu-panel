/**
 * CSRF protection using double-submit cookie pattern.
 *
 * - On login, a random CSRF token is set in a readable cookie (csrf-token)
 * - On mutating requests (POST/PUT/PATCH/DELETE), the client must send
 *   the same token in the X-CSRF-Token header
 * - We compare header vs. cookie value (same-origin enforced)
 */
import type { FastifyRequest, FastifyReply } from 'fastify';
export declare function generateCsrfToken(): string;
/**
 * Verify CSRF token for mutating requests.
 * Call this in a preHandler hook on protected routes.
 */
export declare function csrfVerify(request: FastifyRequest, reply: FastifyReply): Promise<void>;
//# sourceMappingURL=csrf.d.ts.map