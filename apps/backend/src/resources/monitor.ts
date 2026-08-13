/**
 * Resource monitoring — reads /proc/<pid>/stat and /proc/<pid>/status
 * to report CPU and RAM usage for running processes.
 */

import fs from 'fs';
import type { ServerStats } from '@panel/shared';
import { ServerStatus } from '@panel/shared';
import { processManager } from '../process-manager/processManager';
import { prisma } from '../db';

const PROC_AVAILABLE = fs.existsSync('/proc/version');

// Previous CPU times for delta calculation
const prevCpuTimes = new Map<string, { utime: number; stime: number; timestamp: number }>();

/**
 * Read /proc/<pid>/stat fields.
 * Returns null if /proc is unavailable or process doesn't exist.
 */
function readProcStat(pid: number): { utime: number; stime: number } | null {
  if (!PROC_AVAILABLE) return null;
  try {
    const statContent = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const parts = statContent.split(' ');
    // utime is field 14 (0-indexed: 13), stime is field 15 (14)
    const utime = parseInt(parts[13], 10);
    const stime = parseInt(parts[14], 10);
    if (isNaN(utime) || isNaN(stime)) return null;
    return { utime, stime };
  } catch {
    return null;
  }
}

/**
 * Read RSS memory in MB from /proc/<pid>/status
 */
function readProcMemory(pid: number): number | null {
  if (!PROC_AVAILABLE) return null;
  try {
    const statusContent = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
    const match = statusContent.match(/VmRSS:\s+(\d+)\s+kB/);
    if (!match) return null;
    return Math.round(parseInt(match[1], 10) / 1024); // kB -> MB
  } catch {
    return null;
  }
}

/**
 * Calculate CPU usage percentage for a PID.
 * Uses delta between two calls.
 */
function calcCpuPercent(serverId: string, pid: number): number | null {
  const stat = readProcStat(pid);
  if (!stat) return null;

  const now = Date.now();
  const prev = prevCpuTimes.get(serverId);

  prevCpuTimes.set(serverId, { ...stat, timestamp: now });

  if (!prev) return null;

  const deltaTicks = (stat.utime + stat.stime) - (prev.utime + prev.stime);
  const deltaMs = now - prev.timestamp;
  if (deltaMs <= 0) return null;

  // Linux clock ticks per second (usually 100)
  const CLK_TCK = 100;
  const cpuPercent = (deltaTicks / CLK_TCK / (deltaMs / 1000)) * 100;
  return Math.round(cpuPercent * 10) / 10;
}

/**
 * Get stats for a single server.
 */
export async function getServerStats(serverId: string): Promise<ServerStats> {
  const server = await prisma.server.findUnique({
    where: { id: serverId },
    select: { status: true, pid: true, restartCount: true, updatedAt: true },
  });

  if (!server) {
    return {
      serverId,
      pid: null,
      status: ServerStatus.STOPPED,
      cpuPercent: null,
      memoryMb: null,
      uptimeSeconds: null,
      restartCount: 0,
    };
  }

  const isRunning = processManager.isRunning(serverId);
  const pid = isRunning ? processManager.getPid(serverId) : null;

  let cpuPercent: number | null = null;
  let memoryMb: number | null = null;
  let uptimeSeconds: number | null = null;

  if (pid) {
    cpuPercent = calcCpuPercent(serverId, pid);
    memoryMb = readProcMemory(pid);

    const entry = (processManager as any).processes?.get(serverId);
    if (entry?.startedAt) {
      uptimeSeconds = Math.floor((Date.now() - entry.startedAt.getTime()) / 1000);
    }
  }

  return {
    serverId,
    pid,
    status: server.status as ServerStatus,
    cpuPercent,
    memoryMb,
    uptimeSeconds,
    restartCount: server.restartCount,
  };
}

/**
 * Get stats for all running servers.
 */
export async function getAllStats(): Promise<ServerStats[]> {
  const runningIds = processManager.getRunningServers();
  return Promise.all(runningIds.map(getServerStats));
}
