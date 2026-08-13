/**
 * Audit logging — record every significant admin/user action.
 */

import { prisma } from '../db';

export type AuditAction =
  | 'USER_LOGIN'
  | 'USER_LOGOUT'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'USER_DELETED'
  | 'SERVER_CREATED'
  | 'SERVER_UPDATED'
  | 'SERVER_DELETED'
  | 'SERVER_STARTED'
  | 'SERVER_STOPPED'
  | 'SERVER_RESTARTED'
  | 'SERVER_KILLED'
  | 'FILE_UPLOADED'
  | 'FILE_DELETED'
  | 'FILE_RENAMED'
  | 'PACKAGE_INSTALLED'
  | 'PASSWORD_RESET';

export async function auditLog(
  userId: string | null,
  action: AuditAction,
  targetType?: string,
  targetId?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: userId ?? undefined,
        action,
        targetType: targetType ?? null,
        targetId: targetId ?? null,
        metadata: JSON.stringify(metadata ?? {}),
      },
    });
  } catch (err) {
    // Audit logging must not crash the main request
    console.error('[audit] Failed to write audit log:', err);
  }
}
