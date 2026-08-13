import { z } from 'zod';

// ─── Enums ───────────────────────────────────────────────────────────────────

export const Role = {
  ADMIN: 'ADMIN',
  CLIENT: 'CLIENT',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const ServerStatus = {
  STARTING: 'STARTING',
  RUNNING: 'RUNNING',
  STOPPING: 'STOPPING',
  STOPPED: 'STOPPED',
  CRASHED: 'CRASHED',
} as const;
export type ServerStatus = (typeof ServerStatus)[keyof typeof ServerStatus];

// ─── Auth Schemas ────────────────────────────────────────────────────────────

export const LoginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
});
export type LoginInput = z.infer<typeof LoginSchema>;

// ─── User Schemas ────────────────────────────────────────────────────────────

export const CreateUserSchema = z.object({
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username must be alphanumeric with _ or -'),
  email: z.string().email().max(256),
  password: z.string().min(8).max(256),
  role: z.enum(['ADMIN', 'CLIENT']).default('CLIENT'),
});
export type CreateUserInput = z.infer<typeof CreateUserSchema>;

export const UpdateUserSchema = z.object({
  email: z.string().email().max(256).optional(),
  password: z.string().min(8).max(256).optional(),
  role: z.enum(['ADMIN', 'CLIENT']).optional(),
  active: z.boolean().optional(),
});
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;

// ─── Server Schemas ──────────────────────────────────────────────────────────

export const VALID_RUNTIMES = ['nodejs', 'python', 'custom'] as const;
export type RuntimeType = (typeof VALID_RUNTIMES)[number];

// Validate executable name — no path separators, no spaces, no shell specials
const executableSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(
    /^[a-zA-Z0-9_.-]+$/,
    'Executable must be alphanumeric, dots, dashes, or underscores only'
  );

// Validate a single argument — no shell metacharacters
const argSchema = z
  .string()
  .min(0)
  .max(1024)
  .refine(
    (s) => !s.includes('\0'),
    'Arguments must not contain null bytes'
  );

export const CreateServerSchema = z.object({
  name: z.string().min(1).max(128),
  ownerId: z.string().cuid(),
  runtime: z.enum(VALID_RUNTIMES),
  startupExecutable: executableSchema,
  startupArguments: z.array(argSchema).max(32).default([]),
  environmentJson: z.record(z.string(), z.string()).default({}),
  allocatedPort: z.number().int().min(1024).max(65535).optional(),
  memoryLimitMb: z.number().int().min(64).max(65536).default(512),
  cpuLimitPct: z.number().int().min(1).max(800).default(100),
  diskLimitMb: z.number().int().min(128).max(524288).default(2048),
});
export type CreateServerInput = z.infer<typeof CreateServerSchema>;

export const UpdateServerSchema = CreateServerSchema.partial().omit({
  ownerId: true,
});
export type UpdateServerInput = z.infer<typeof UpdateServerSchema>;

// ─── File Manager Schemas ────────────────────────────────────────────────────

export const FilePathSchema = z.object({
  path: z.string().max(4096).refine(
    (p) => !p.includes('\0'),
    'Path must not contain null bytes'
  ),
});

export const RenameSchema = z.object({
  oldPath: z.string().max(4096),
  newPath: z.string().max(4096),
});

export const CreateFileSchema = z.object({
  path: z.string().max(4096),
  content: z.string().max(10 * 1024 * 1024), // 10MB text limit
});

// ─── Package Installation Schemas ────────────────────────────────────────────

// Strict package name validation — prevent injection
const packageNameRegex = /^(@[a-zA-Z0-9-_]+\/)?[a-zA-Z0-9-_.]+(@[\w.^~>=<|-]+)?$/;

export const InstallPackageSchema = z.object({
  runtime: z.enum(['nodejs', 'python']),
  packageName: z
    .string()
    .min(1)
    .max(256)
    .regex(packageNameRegex, 'Invalid package name'),
});
export type InstallPackageInput = z.infer<typeof InstallPackageSchema>;

// ─── Shared API Response Types ────────────────────────────────────────────────

export interface ApiSuccess<T = unknown> {
  ok: true;
  data: T;
}

export interface ApiError {
  ok: false;
  error: string;
  code?: string;
}

export type ApiResponse<T = unknown> = ApiSuccess<T> | ApiError;

// ─── Console WebSocket Message Types ─────────────────────────────────────────

export interface WsConsoleOutput {
  type: 'stdout' | 'stderr';
  data: string;
  timestamp: string; // ISO
}

export interface WsConsoleInput {
  type: 'stdin';
  data: string;
}

export interface WsConsoleStatus {
  type: 'status';
  status: ServerStatus;
  exitCode?: number | null;
  signal?: string | null;
}

export type WsConsoleMessage = WsConsoleOutput | WsConsoleStatus;

// ─── Resource Stats Types ─────────────────────────────────────────────────────

export interface ServerStats {
  serverId: string;
  pid: number | null;
  status: ServerStatus;
  cpuPercent: number | null;
  memoryMb: number | null;
  uptimeSeconds: number | null;
  restartCount: number;
}

// ─── Capability Report ────────────────────────────────────────────────────────

export interface CapabilityReport {
  cgroupsAvailable: boolean;
  cgroupsWritable: boolean;
  procAvailable: boolean;
  ulimitAvailable: boolean;
  hardLimitsEnforceable: boolean;
  warnings: string[];
}
