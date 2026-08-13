/**
 * Auth module — session management, password hashing, login/logout.
 */
import type { User } from '@prisma/client';
export declare function hashPassword(password: string): Promise<string>;
export declare function verifyPassword(hash: string, password: string): Promise<boolean>;
export declare function createSession(userId: string): Promise<string>;
export declare function getSession(sessionId: string): Promise<{
    user: User;
} | null>;
export declare function deleteSession(sessionId: string): Promise<void>;
export declare function deleteUserSessions(userId: string): Promise<void>;
export declare function cleanupExpiredSessions(): Promise<void>;
//# sourceMappingURL=authService.d.ts.map