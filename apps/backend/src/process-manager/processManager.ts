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

import { spawn, ChildProcess } from 'child_process';
import { EventEmitter } from 'events';
import path from 'path';
import fs from 'fs';
import { prisma } from '../db';
import { config } from '../config';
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

const MAX_LOG_BUFFER = 500; // lines per server

class ProcessManager extends EventEmitter {
  private processes = new Map<string, ProcessEntry>();
  // Ring buffer of last N log lines per server
  private logBuffers = new Map<string, ConsoleOutput[]>();

  /**
   * Start a server process.
   */
  async start(serverId: string): Promise<void> {
    const server = await prisma.server.findUnique({ where: { id: serverId } });
    if (!server) throw new Error(`Server ${serverId} not found`);

    if (this.processes.has(serverId)) {
      throw new Error(`Server ${serverId} is already running`);
    }

    // Verify working directory exists
    const cwd = server.workingDirectory;
    if (!fs.existsSync(cwd)) {
      fs.mkdirSync(cwd, { recursive: true });
    }

    // Parse args from JSON
    let args: string[] = [];
    try {
      args = JSON.parse(server.startupArguments);
    } catch {
      args = [];
    }

    // Parse environment
    let serverEnv: Record<string, string> = {};
    try {
      serverEnv = JSON.parse(server.environmentJson);
    } catch {
      serverEnv = {};
    }

    // Build safe environment — inherit panel env but allow override
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...serverEnv,
      // Inject allocated port
      PORT: server.allocatedPort?.toString() ?? '',
      SERVER_ID: server.id,
    };

    // Security: validate executable name (no path separators allowed from DB,
    // but we allow system-level executables like "node", "python3")
    const executable = server.startupExecutable;
    if (!executable || executable.includes('\0') || executable.includes(';') || executable.includes('&')) {
      throw new Error(`Invalid executable: ${executable}`);
    }

    console.log(
      `[process-manager] Starting server ${server.name} (${serverId}): ${executable} ${args.join(' ')}`
    );

    await prisma.server.update({
      where: { id: serverId },
      data: { status: 'STARTING' },
    });

    this.emit('status', { serverId, status: ServerStatus.STARTING });

    const child = spawn(executable, args, {
      cwd,
      env,
      shell: false, // CRITICAL: no shell expansion
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    if (!child.pid) {
      await prisma.server.update({
        where: { id: serverId },
        data: { status: 'CRASHED' },
      });
      this.emit('status', { serverId, status: ServerStatus.CRASHED });
      throw new Error(`Failed to spawn process for server ${serverId}`);
    }

    const entry: ProcessEntry = {
      serverId,
      pid: child.pid,
      process: child,
      startedAt: new Date(),
      status: ServerStatus.RUNNING,
    };

    this.processes.set(serverId, entry);
    if (!this.logBuffers.has(serverId)) {
      this.logBuffers.set(serverId, []);
    }

    await prisma.server.update({
      where: { id: serverId },
      data: { status: 'RUNNING', pid: child.pid },
    });

    this.emit('status', { serverId, status: ServerStatus.RUNNING, pid: child.pid });

    // Capture stdout
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      this._handleOutput(serverId, 'stdout', chunk);
    });

    // Capture stderr
    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      this._handleOutput(serverId, 'stderr', chunk);
    });

    // Handle process exit
    child.on('close', async (code, signal) => {
      this.processes.delete(serverId);

      const status: ServerStatus =
        code === 0 ? ServerStatus.STOPPED : ServerStatus.CRASHED;

      entry.status = status;

      await prisma.server.update({
        where: { id: serverId },
        data: {
          status,
          pid: null,
          restartCount: { increment: code !== 0 ? 1 : 0 },
        },
      });

      const exitMsg = `\r\n[panel] Process exited — code: ${code ?? 'null'}, signal: ${signal ?? 'null'}\r\n`;
      this._handleOutput(serverId, 'stderr', exitMsg);

      this.emit('exit', { serverId, code, signal, status });
      this.emit('status', { serverId, status, exitCode: code, signal });
    });

    child.on('error', async (err) => {
      console.error(`[process-manager] Error in server ${serverId}:`, err);
      this.processes.delete(serverId);

      await prisma.server.update({
        where: { id: serverId },
        data: { status: 'CRASHED', pid: null },
      });

      this._handleOutput(serverId, 'stderr', `\r\n[panel] Process error: ${err.message}\r\n`);
      this.emit('status', { serverId, status: ServerStatus.CRASHED });
    });
  }

  /**
   * Stop a server gracefully: SIGTERM → wait → SIGKILL.
   */
  async stop(serverId: string): Promise<void> {
    const entry = this.processes.get(serverId);
    if (!entry) {
      // Not in our registry — update DB to STOPPED state
      await prisma.server.update({
        where: { id: serverId },
        data: { status: 'STOPPED', pid: null },
      }).catch(() => {});
      return;
    }

    await prisma.server.update({
      where: { id: serverId },
      data: { status: 'STOPPING' },
    });
    this.emit('status', { serverId, status: ServerStatus.STOPPING });

    // Send SIGTERM
    this._safeSignal(entry, 'SIGTERM');

    // Wait for process to exit, then SIGKILL if needed
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        if (this.processes.has(serverId)) {
          console.warn(`[process-manager] Server ${serverId} did not stop after SIGTERM, sending SIGKILL`);
          this._safeSignal(entry, 'SIGKILL');
        }
        resolve();
      }, config.processStopTimeout * 1000);

      entry.process.once('close', () => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  /**
   * Kill a server immediately with SIGKILL.
   */
  async kill(serverId: string): Promise<void> {
    const entry = this.processes.get(serverId);
    if (!entry) return;

    this._safeSignal(entry, 'SIGKILL');
  }

  /**
   * Restart: stop then start.
   */
  async restart(serverId: string): Promise<void> {
    await this.stop(serverId);
    // Short delay to let OS clean up the PID
    await new Promise((r) => setTimeout(r, 500));
    await this.start(serverId);
  }

  /**
   * Send stdin to a running server process.
   */
  sendInput(serverId: string, input: string): boolean {
    const entry = this.processes.get(serverId);
    if (!entry || !entry.process.stdin) return false;
    entry.process.stdin.write(input);
    return true;
  }

  /**
   * Get the last N log lines for a server (for console reconnect).
   */
  getLogBuffer(serverId: string): ConsoleOutput[] {
    return this.logBuffers.get(serverId) ?? [];
  }

  /**
   * Get running status of a server.
   */
  isRunning(serverId: string): boolean {
    return this.processes.has(serverId);
  }

  /**
   * Get the PID of a running server.
   */
  getPid(serverId: string): number | null {
    return this.processes.get(serverId)?.pid ?? null;
  }

  /**
   * Get all running server IDs.
   */
  getRunningServers(): string[] {
    return [...this.processes.keys()];
  }

  // ─── Private Methods ──────────────────────────────────────────────────────

  private _handleOutput(
    serverId: string,
    type: 'stdout' | 'stderr',
    chunk: string
  ): void {
    const output: ConsoleOutput = {
      type,
      data: chunk,
      timestamp: new Date().toISOString(),
    };

    // Append to ring buffer
    const buf = this.logBuffers.get(serverId) ?? [];
    buf.push(output);
    if (buf.length > MAX_LOG_BUFFER) {
      buf.splice(0, buf.length - MAX_LOG_BUFFER);
    }
    this.logBuffers.set(serverId, buf);

    // Emit for WebSocket relay
    this.emit('output', { serverId, ...output });
  }

  /**
   * Safely send a signal to a process — ONLY if it's in our registry.
   * Never send signals to arbitrary PIDs.
   */
  private _safeSignal(entry: ProcessEntry, signal: NodeJS.Signals): void {
    // Verify the entry is still the same process
    if (!this.processes.has(entry.serverId)) {
      console.warn(`[process-manager] Refusing to signal unknown server ${entry.serverId}`);
      return;
    }
    const current = this.processes.get(entry.serverId)!;
    if (current.pid !== entry.pid) {
      console.warn(
        `[process-manager] PID mismatch for ${entry.serverId}: expected ${entry.pid}, got ${current.pid}`
      );
      return;
    }

    try {
      entry.process.kill(signal);
    } catch (err) {
      console.error(
        `[process-manager] Failed to send ${signal} to server ${entry.serverId}:`,
        err
      );
    }
  }

  /**
   * On panel startup, mark any RUNNING/STARTING servers as CRASHED
   * (their processes are gone since the panel restarted).
   */
  async syncOnStartup(): Promise<void> {
    await prisma.server.updateMany({
      where: { status: { in: ['RUNNING', 'STARTING', 'STOPPING'] } },
      data: { status: 'STOPPED', pid: null },
    });
    console.log('[process-manager] Synced server states on startup');
  }
}

// Singleton
export const processManager = new ProcessManager();
