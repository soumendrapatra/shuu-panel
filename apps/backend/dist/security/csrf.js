"use strict";
/**
 * CSRF protection using double-submit cookie pattern.
 *
 * - On login, a random CSRF token is set in a readable cookie (csrf-token)
 * - On mutating requests (POST/PUT/PATCH/DELETE), the client must send
 *   the same token in the X-CSRF-Token header
 * - We compare header vs. cookie value (same-origin enforced)
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateCsrfToken = generateCsrfToken;
exports.csrfVerify = csrfVerify;
const crypto_1 = __importDefault(require("crypto"));
function generateCsrfToken() {
    return crypto_1.default.randomBytes(32).toString('hex');
}
/**
 * Verify CSRF token for mutating requests.
 * Call this in a preHandler hook on protected routes.
 */
async function csrfVerify(request, reply) {
    const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
    if (safeMethods.has(request.method))
        return;
    // Exempt login from CSRF checks
    if (request.url === '/api/auth/login')
        return;
    const tokenFromCookie = request.cookies['csrf-token'];
    const tokenFromHeader = request.headers['x-csrf-token'];
    if (!tokenFromCookie || !tokenFromHeader) {
        reply.status(403).send({ ok: false, error: 'CSRF token missing', code: 'CSRF_MISSING' });
        return;
    }
    // Constant-time comparison
    if (tokenFromCookie.length !== tokenFromHeader.length ||
        !crypto_1.default.timingSafeEqual(Buffer.from(tokenFromCookie), Buffer.from(tokenFromHeader))) {
        reply.status(403).send({ ok: false, error: 'CSRF token mismatch', code: 'CSRF_INVALID' });
    }
}
//# sourceMappingURL=csrf.js.map