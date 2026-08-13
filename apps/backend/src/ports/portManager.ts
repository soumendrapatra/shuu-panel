/**
 * Port allocator — find and reserve available ports in the configured range.
 */

import net from 'net';
import { prisma } from '../db';
import { config } from '../config';

/**
 * Check if a port is available on 0.0.0.0.
 */
function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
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
export async function allocatePort(serverId?: string): Promise<number> {
  const { portRangeStart, portRangeEnd } = config;

  // Get all allocated ports from DB
  const allocations = await prisma.portAllocation.findMany({
    select: { port: true },
  });
  const usedPorts = new Set(allocations.map((a) => a.port));

  for (let port = portRangeStart; port <= portRangeEnd; port++) {
    if (usedPorts.has(port)) continue;

    const available = await isPortAvailable(port);
    if (available) {
      return port;
    }
  }

  throw new Error(
    `No available ports in range ${portRangeStart}–${portRangeEnd}`
  );
}

/**
 * Reserve a port in the database for a server.
 */
export async function reservePort(
  serverId: string,
  port: number
): Promise<void> {
  await prisma.portAllocation.upsert({
    where: { serverId },
    update: { port },
    create: { serverId, port },
  });
  await prisma.server.update({
    where: { id: serverId },
    data: { allocatedPort: port },
  });
}

/**
 * Release a port allocation when a server is deleted.
 */
export async function releasePort(serverId: string): Promise<void> {
  await prisma.portAllocation
    .delete({ where: { serverId } })
    .catch(() => {/* no-op if not allocated */});
}

/**
 * Validate that a manually-specified port is within range and not already taken.
 */
export async function validateManualPort(
  port: number,
  excludeServerId?: string
): Promise<void> {
  const { portRangeStart, portRangeEnd } = config;
  if (port < portRangeStart || port > portRangeEnd) {
    throw new Error(
      `Port ${port} is outside the allowed range (${portRangeStart}–${portRangeEnd})`
    );
  }

  const existing = await prisma.portAllocation.findFirst({
    where: {
      port,
      ...(excludeServerId ? { NOT: { serverId: excludeServerId } } : {}),
    },
  });

  if (existing) {
    throw new Error(`Port ${port} is already allocated to another server`);
  }
}
