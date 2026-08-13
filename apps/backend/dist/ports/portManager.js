"use strict";
/**
 * Port allocator — find and reserve available ports in the configured range.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.allocatePort = allocatePort;
exports.reservePort = reservePort;
exports.releasePort = releasePort;
exports.validateManualPort = validateManualPort;
const net_1 = __importDefault(require("net"));
const db_1 = require("../db");
const config_1 = require("../config");
/**
 * Check if a port is available on 0.0.0.0.
 */
function isPortAvailable(port) {
    return new Promise((resolve) => {
        const server = net_1.default.createServer();
        server.unref();
        server.on('error', () => resolve(false));
        server.listen(port, '0.0.0.0', () => {
            server.close(() => resolve(true));
        });
    });
}
/**
 * Find an available port in the configured range, excluding already-allocated ports.
 * Returns the port number, or throws if none is available.
 */
async function allocatePort(serverId) {
    const { portRangeStart, portRangeEnd } = config_1.config;
    // Get all allocated ports from DB
    const allocations = await db_1.prisma.portAllocation.findMany({
        select: { port: true },
    });
    const usedPorts = new Set(allocations.map((a) => a.port));
    for (let port = portRangeStart; port <= portRangeEnd; port++) {
        if (usedPorts.has(port))
            continue;
        const available = await isPortAvailable(port);
        if (available) {
            return port;
        }
    }
    throw new Error(`No available ports in range ${portRangeStart}–${portRangeEnd}`);
}
/**
 * Reserve a port in the database for a server.
 */
async function reservePort(serverId, port) {
    await db_1.prisma.portAllocation.upsert({
        where: { serverId },
        update: { port },
        create: { serverId, port },
    });
    await db_1.prisma.server.update({
        where: { id: serverId },
        data: { allocatedPort: port },
    });
}
/**
 * Release a port allocation when a server is deleted.
 */
async function releasePort(serverId) {
    await db_1.prisma.portAllocation
        .delete({ where: { serverId } })
        .catch(() => { });
}
/**
 * Validate that a manually-specified port is within range and not already taken.
 */
async function validateManualPort(port, excludeServerId) {
    const { portRangeStart, portRangeEnd } = config_1.config;
    if (port < portRangeStart || port > portRangeEnd) {
        throw new Error(`Port ${port} is outside the allowed range (${portRangeStart}–${portRangeEnd})`);
    }
    const existing = await db_1.prisma.portAllocation.findFirst({
        where: {
            port,
            ...(excludeServerId ? { NOT: { serverId: excludeServerId } } : {}),
        },
    });
    if (existing) {
        throw new Error(`Port ${port} is already allocated to another server`);
    }
}
//# sourceMappingURL=portManager.js.map