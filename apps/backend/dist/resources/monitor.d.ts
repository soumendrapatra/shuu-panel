/**
 * Resource monitoring — reads /proc/<pid>/stat and /proc/<pid>/status
 * to report CPU and RAM usage for running processes.
 */
import type { ServerStats } from '@panel/shared';
/**
 * Get stats for a single server.
 */
export declare function getServerStats(serverId: string): Promise<ServerStats>;
/**
 * Get stats for all running servers.
 */
export declare function getAllStats(): Promise<ServerStats[]>;
//# sourceMappingURL=monitor.d.ts.map