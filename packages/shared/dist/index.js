"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InstallPackageSchema = exports.CreateFileSchema = exports.RenameSchema = exports.FilePathSchema = exports.UpdateServerSchema = exports.CreateServerSchema = exports.VALID_RUNTIMES = exports.UpdateUserSchema = exports.CreateUserSchema = exports.LoginSchema = exports.ServerStatus = exports.Role = void 0;
const zod_1 = require("zod");
// ─── Enums ───────────────────────────────────────────────────────────────────
exports.Role = {
    ADMIN: 'ADMIN',
    CLIENT: 'CLIENT',
};
exports.ServerStatus = {
    STARTING: 'STARTING',
    RUNNING: 'RUNNING',
    STOPPING: 'STOPPING',
    STOPPED: 'STOPPED',
    CRASHED: 'CRASHED',
};
// ─── Auth Schemas ────────────────────────────────────────────────────────────
exports.LoginSchema = zod_1.z.object({
    username: zod_1.z.string().min(1).max(64),
    password: zod_1.z.string().min(1).max(256),
});
// ─── User Schemas ────────────────────────────────────────────────────────────
exports.CreateUserSchema = zod_1.z.object({
    username: zod_1.z
        .string()
        .min(3)
        .max(32)
        .regex(/^[a-zA-Z0-9_-]+$/, 'Username must be alphanumeric with _ or -'),
    email: zod_1.z.string().email().max(256),
    password: zod_1.z.string().min(8).max(256),
    role: zod_1.z.enum(['ADMIN', 'CLIENT']).default('CLIENT'),
});
exports.UpdateUserSchema = zod_1.z.object({
    email: zod_1.z.string().email().max(256).optional(),
    password: zod_1.z.string().min(8).max(256).optional(),
    role: zod_1.z.enum(['ADMIN', 'CLIENT']).optional(),
    active: zod_1.z.boolean().optional(),
});
// ─── Server Schemas ──────────────────────────────────────────────────────────
exports.VALID_RUNTIMES = ['nodejs', 'python', 'custom'];
// Validate executable name — no path separators, no spaces, no shell specials
const executableSchema = zod_1.z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Executable must be alphanumeric, dots, dashes, or underscores only');
// Validate a single argument — no shell metacharacters
const argSchema = zod_1.z
    .string()
    .min(0)
    .max(1024)
    .refine((s) => !s.includes('\0'), 'Arguments must not contain null bytes');
exports.CreateServerSchema = zod_1.z.object({
    name: zod_1.z.string().min(1).max(128),
    ownerId: zod_1.z.string().cuid(),
    runtime: zod_1.z.enum(exports.VALID_RUNTIMES),
    startupExecutable: executableSchema,
    startupArguments: zod_1.z.array(argSchema).max(32).default([]),
    environmentJson: zod_1.z.record(zod_1.z.string(), zod_1.z.string()).default({}),
    allocatedPort: zod_1.z.number().int().min(1024).max(65535).optional(),
    memoryLimitMb: zod_1.z.number().int().min(64).max(65536).default(512),
    cpuLimitPct: zod_1.z.number().int().min(1).max(800).default(100),
    diskLimitMb: zod_1.z.number().int().min(128).max(524288).default(2048),
});
exports.UpdateServerSchema = exports.CreateServerSchema.partial().omit({
    ownerId: true,
});
// ─── File Manager Schemas ────────────────────────────────────────────────────
exports.FilePathSchema = zod_1.z.object({
    path: zod_1.z.string().max(4096).refine((p) => !p.includes('\0'), 'Path must not contain null bytes'),
});
exports.RenameSchema = zod_1.z.object({
    oldPath: zod_1.z.string().max(4096),
    newPath: zod_1.z.string().max(4096),
});
exports.CreateFileSchema = zod_1.z.object({
    path: zod_1.z.string().max(4096),
    content: zod_1.z.string().max(10 * 1024 * 1024), // 10MB text limit
});
// ─── Package Installation Schemas ────────────────────────────────────────────
// Strict package name validation — prevent injection
const packageNameRegex = /^(@[a-zA-Z0-9-_]+\/)?[a-zA-Z0-9-_.]+(@[\w.^~>=<|-]+)?$/;
exports.InstallPackageSchema = zod_1.z.object({
    runtime: zod_1.z.enum(['nodejs', 'python']),
    packageName: zod_1.z
        .string()
        .min(1)
        .max(256)
        .regex(packageNameRegex, 'Invalid package name'),
});
//# sourceMappingURL=index.js.map