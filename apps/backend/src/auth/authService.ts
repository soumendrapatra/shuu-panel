/**
 * Auth module — session management, password hashing, login/logout.
 */

import argon2 from 'argon2';
import crypto from 'crypto';
import { prisma } from '../db';
import type { User } from '@prisma/client';

const SESSION_TTL_HOURS = 24 * 7; // 7 days

// ─── Password Hashing ────────────────────────────────────────────────────────

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,   // 64 MB
    timeCost: 3,
    parallelism: 4,
  });
}

export async function verifyPassword(
  hash: string,
  password: string
): Promise<boolean> {
  return argon2.verify(hash, password);
}

// ─── Session Management ──────────────────────────────────────────────────────

export async function createSession(userId: string): Promise<string> {
  const sessionId = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      id: sessionId,
      userId,
      expiresAt,
    },
  });

  return sessionId;
}

export async function getSession(
  sessionId: string
): Promise<{ user: User } | null> {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { user: true },
  });

  if (!session) return null;
  if (session.expiresAt < new Date()) {
    // Expired — clean up
    await prisma.session.delete({ where: { id: sessionId } }).catch(() => {});
    return null;
  }
  if (!session.user.active) return null;

  return { user: session.user };
}

export async function deleteSession(sessionId: string): Promise<void> {
  await prisma.session.delete({ where: { id: sessionId } }).catch(() => {});
}

export async function deleteUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}

// ─── Session Cleanup ─────────────────────────────────────────────────────────

export async function cleanupExpiredSessions(): Promise<void> {
  await prisma.session.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
}
