/**
 * Port allocator — find and reserve available ports in the configured range.
 */
/**
 * Find an available port in the configured range, excluding already-allocated ports.
 * Returns the port number, or throws if none is available.
 */
export declare function allocatePort(serverId?: string): Promise<number>;
/**
 * Reserve a port in the database for a server.
 */
export declare function reservePort(serverId: string, port: number): Promise<void>;
/**
 * Release a port allocation when a server is deleted.
 */
export declare function releasePort(serverId: string): Promise<void>;
/**
 * Validate that a manually-specified port is within range and not already taken.
 */
export declare function validateManualPort(port: number, excludeServerId?: string): Promise<void>;
//# sourceMappingURL=portManager.d.ts.map