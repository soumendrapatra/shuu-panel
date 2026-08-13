"use strict";
/**
 * Auth module — session management, password hashing, login/logout.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
exports.createSession = createSession;
exports.getSession = getSession;
exports.deleteSession = deleteSession;
exports.deleteUserSessions = deleteUserSessions;
exports.cleanupExpiredSessions = cleanupExpiredSessions;
const argon2_1 = __importDefault(require("argon2"));
const crypto_1 = __importDefault(require("crypto"));
const db_1 = require("../db");
const SESSION_TTL_HOURS = 24 * 7; // 7 days
// ─── Password Hashing ────────────────────────────────────────────────────────
async function hashPassword(password) {
    return argon2_1.default.hash(password, {
        type: argon2_1.default.argon2id,
        memoryCost: 65536, // 64 MB
        timeCost: 3,
        parallelism: 4,
    });
}
async function verifyPassword(hash, password) {
    return argon2_1.default.verify(hash, password);
}
// ─── Session Management ──────────────────────────────────────────────────────
async function createSession(userId) {
    const sessionId = crypto_1.default.randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);
    await db_1.prisma.session.create({
        data: {
            id: sessionId,
            userId,
            expiresAt,
        },
    });
    return sessionId;
}
async function getSession(sessionId) {
    const session = await db_1.prisma.session.findUnique({
        where: { id: sessionId },
        include: { user: true },
    });
    if (!session)
        return null;
    if (session.expiresAt < new Date()) {
        // Expired — clean up
        await db_1.prisma.session.delete({ where: { id: sessionId } }).catch(() => { });
        return null;
    }
    if (!session.user.active)
        return null;
    return { user: session.user };
}
async function deleteSession(sessionId) {
    await db_1.prisma.session.delete({ where: { id: sessionId } }).catch(() => { });
}
async function deleteUserSessions(userId) {
    await db_1.prisma.session.deleteMany({ where: { userId } });
}
// ─── Session Cleanup ─────────────────────────────────────────────────────────
async function cleanupExpiredSessions() {
    await db_1.prisma.session.deleteMany({
        where: { expiresAt: { lt: new Date() } },
    });
}
//# sourceMappingURL=authService.js.map