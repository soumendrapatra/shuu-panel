/**
 * ProcessManager — manages all child processes for hosted servers.
 *
 * SAFETY RULES:
 * 1. Never use shell: true with user-supplied data
 * 2. Always spawn with absolute executable path (or validated name)
 * 3. Track processes by internal UUID, not just PID (PIDs can be reused)
 * 4. Always verify PID ownership before sending signals
 * 5. Never kill a PID not in our internal registry
 */
import { ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import { ServerStatus } from '@panel/shared';
export interface ProcessEntry {
    serverId: string;
    pid: number;
    process: ChildProcess;
    startedAt: Date;
    status: ServerStatus;
}
export interface ConsoleOutput {
    type: 'stdout' | 'stderr';
    data: string;
    timestamp: string;
}
declare class ProcessManager extends EventEmitter {
    private processes;
    private logBuffers;
    /**
     * Start a server process.
     */
    start(serverId: string): Promise<void>;
    /**
     * Stop a server gracefully: SIGTERM → wait → SIGKILL.
     */
    stop(serverId: string): Promise<void>;
    /**
     * Kill a server immediately with SIGKILL.
     */
    kill(serverId: string): Promise<void>;
    /**
     * Restart: stop then start.
     */
    restart(serverId: string): Promise<void>;
    /**
     * Send stdin to a running server process.
     */
    sendInput(serverId: string, input: string): boolean;
    /**
     * Get the last N log lines for a server (for console reconnect).
     */
    getLogBuffer(serverId: string): ConsoleOutput[];
    /**
     * Get running status of a server.
     */
    isRunning(serverId: string): boolean;
    /**
     * Get the PID of a running server.
     */
    getPid(serverId: string): number | null;
    /**
     * Get all running server IDs.
     */
    getRunningServers(): string[];
    private _handleOutput;
    /**
     * Safely send a signal to a process — ONLY if it's in our registry.
     * Never send signals to arbitrary PIDs.
     */
    private _safeSignal;
    /**
     * On panel startup, mark any RUNNING/STARTING servers as CRASHED
     * (their processes are gone since the panel restarted).
     */
    syncOnStartup(): Promise<void>;
}
export declare const processManager: ProcessManager;
export {};
//# sourceMappingURL=processManager.d.ts.map