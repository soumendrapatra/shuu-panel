"use strict";
/**
 * Audit logging — record every significant admin/user action.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditLog = auditLog;
const db_1 = require("../db");
async function auditLog(userId, action, targetType, targetId, metadata) {
    try {
        await db_1.prisma.auditLog.create({
            data: {
                userId: userId ?? undefined,
                action,
                targetType: targetType ?? null,
                targetId: targetId ?? null,
                metadata: JSON.stringify(metadata ?? {}),
            },
        });
    }
    catch (err) {
        // Audit logging must not crash the main request
        console.error('[audit] Failed to write audit log:', err);
    }
}
//# sourceMappingURL=auditLog.js.map