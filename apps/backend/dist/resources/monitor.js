"use strict";
/**
 * Resource monitoring — reads /proc/<pid>/stat and /proc/<pid>/status
 * to report CPU and RAM usage for running processes.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getServerStats = getServerStats;
exports.getAllStats = getAllStats;
const fs_1 = __importDefault(require("fs"));
const shared_1 = require("@panel/shared");
const processManager_1 = require("../process-manager/processManager");
const db_1 = require("../db");
const PROC_AVAILABLE = fs_1.default.existsSync('/proc/version');
// Previous CPU times for delta calculation
const prevCpuTimes = new Map();
/**
 * Read /proc/<pid>/stat fields.
 * Returns null if /proc is unavailable or process doesn't exist.
 */
function readProcStat(pid) {
    if (!PROC_AVAILABLE)
        return null;
    try {
        const statContent = fs_1.default.readFileSync(`/proc/${pid}/stat`, 'utf8');
        const parts = statContent.split(' ');
        // utime is field 14 (0-indexed: 13), stime is field 15 (14)
        const utime = parseInt(parts[13], 10);
        const stime = parseInt(parts[14], 10);
        if (isNaN(utime) || isNaN(stime))
            return null;
        return { utime, stime };
    }
    catch {
        return null;
    }
}
/**
 * Read RSS memory in MB from /proc/<pid>/status
 */
function readProcMemory(pid) {
    if (!PROC_AVAILABLE)
        return null;
    try {
        const statusContent = fs_1.default.readFileSync(`/proc/${pid}/status`, 'utf8');
        const match = statusContent.match(/VmRSS:\s+(\d+)\s+kB/);
        if (!match)
            return null;
        return Math.round(parseInt(match[1], 10) / 1024); // kB -> MB
    }
    catch {
        return null;
    }
}
/**
 * Calculate CPU usage percentage for a PID.
 * Uses delta between two calls.
 */
function calcCpuPercent(serverId, pid) {
    const stat = readProcStat(pid);
    if (!stat)
        return null;
    const now = Date.now();
    const prev = prevCpuTimes.get(serverId);
    prevCpuTimes.set(serverId, { ...stat, timestamp: now });
    if (!prev)
        return null;
    const deltaTicks = (stat.utime + stat.stime) - (prev.utime + prev.stime);
    const deltaMs = now - prev.timestamp;
    if (deltaMs <= 0)
        return null;
    // Linux clock ticks per second (usually 100)
    const CLK_TCK = 100;
    const cpuPercent = (deltaTicks / CLK_TCK / (deltaMs / 1000)) * 100;
    return Math.round(cpuPercent * 10) / 10;
}
/**
 * Get stats for a single server.
 */
async function getServerStats(serverId) {
    const server = await db_1.prisma.server.findUnique({
        where: { id: serverId },
        select: { status: true, pid: true, restartCount: true, updatedAt: true },
    });
    if (!server) {
        return {
            serverId,
            pid: null,
            status: shared_1.ServerStatus.STOPPED,
            cpuPercent: null,
            memoryMb: null,
            uptimeSeconds: null,
            restartCount: 0,
        };
    }
    const isRunning = processManager_1.processManager.isRunning(serverId);
    const pid = isRunning ? processManager_1.processManager.getPid(serverId) : null;
    let cpuPercent = null;
    let memoryMb = null;
    let uptimeSeconds = null;
    if (pid) {
        cpuPercent = calcCpuPercent(serverId, pid);
        memoryMb = readProcMemory(pid);
        const entry = processManager_1.processManager.processes?.get(serverId);
        if (entry?.startedAt) {
            uptimeSeconds = Math.floor((Date.now() - entry.startedAt.getTime()) / 1000);
        }
    }
    return {
        serverId,
        pid,
        status: server.status,
        cpuPercent,
        memoryMb,
        uptimeSeconds,
        restartCount: server.restartCount,
    };
}
/**
 * Get stats for all running servers.
 */
async function getAllStats() {
    const runningIds = processManager_1.processManager.getRunningServers();
    return Promise.all(runningIds.map(getServerStats));
}
//# sourceMappingURL=monitor.js.map