import { z } from 'zod';
export declare const Role: {
    readonly ADMIN: "ADMIN";
    readonly CLIENT: "CLIENT";
};
export type Role = (typeof Role)[keyof typeof Role];
export declare const ServerStatus: {
    readonly STARTING: "STARTING";
    readonly RUNNING: "RUNNING";
    readonly STOPPING: "STOPPING";
    readonly STOPPED: "STOPPED";
    readonly CRASHED: "CRASHED";
};
export type ServerStatus = (typeof ServerStatus)[keyof typeof ServerStatus];
export declare const LoginSchema: z.ZodObject<{
    username: z.ZodString;
    password: z.ZodString;
}, "strip", z.ZodTypeAny, {
    username: string;
    password: string;
}, {
    username: string;
    password: string;
}>;
export type LoginInput = z.infer<typeof LoginSchema>;
export declare const CreateUserSchema: z.ZodObject<{
    username: z.ZodString;
    email: z.ZodString;
    password: z.ZodString;
    role: z.ZodDefault<z.ZodEnum<["ADMIN", "CLIENT"]>>;
}, "strip", z.ZodTypeAny, {
    username: string;
    email: string;
    role: "ADMIN" | "CLIENT";
    password: string;
}, {
    username: string;
    email: string;
    password: string;
    role?: "ADMIN" | "CLIENT" | undefined;
}>;
export type CreateUserInput = z.infer<typeof CreateUserSchema>;
export declare const UpdateUserSchema: z.ZodObject<{
    email: z.ZodOptional<z.ZodString>;
    password: z.ZodOptional<z.ZodString>;
    role: z.ZodOptional<z.ZodEnum<["ADMIN", "CLIENT"]>>;
    active: z.ZodOptional<z.ZodBoolean>;
}, "strip", z.ZodTypeAny, {
    email?: string | undefined;
    role?: "ADMIN" | "CLIENT" | undefined;
    active?: boolean | undefined;
    password?: string | undefined;
}, {
    email?: string | undefined;
    role?: "ADMIN" | "CLIENT" | undefined;
    active?: boolean | undefined;
    password?: string | undefined;
}>;
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;
export declare const VALID_RUNTIMES: readonly ["nodejs", "python", "custom"];
export type RuntimeType = (typeof VALID_RUNTIMES)[number];
export declare const CreateServerSchema: z.ZodObject<{
    name: z.ZodString;
    ownerId: z.ZodString;
    runtime: z.ZodEnum<["nodejs", "python", "custom"]>;
    startupExecutable: z.ZodString;
    startupArguments: z.ZodDefault<z.ZodArray<z.ZodEffects<z.ZodString, string, string>, "many">>;
    environmentJson: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodString>>;
    allocatedPort: z.ZodOptional<z.ZodNumber>;
    memoryLimitMb: z.ZodDefault<z.ZodNumber>;
    cpuLimitPct: z.ZodDefault<z.ZodNumber>;
    diskLimitMb: z.ZodDefault<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    name: string;
    ownerId: string;
    runtime: "nodejs" | "python" | "custom";
    startupExecutable: string;
    startupArguments: string[];
    environmentJson: Record<string, string>;
    memoryLimitMb: number;
    cpuLimitPct: number;
    diskLimitMb: number;
    allocatedPort?: number | undefined;
}, {
    name: string;
    ownerId: string;
    runtime: "nodejs" | "python" | "custom";
    startupExecutable: string;
    startupArguments?: string[] | undefined;
    environmentJson?: Record<string, string> | undefined;
    allocatedPort?: number | undefined;
    memoryLimitMb?: number | undefined;
    cpuLimitPct?: number | undefined;
    diskLimitMb?: number | undefined;
}>;
export type CreateServerInput = z.infer<typeof CreateServerSchema>;
export declare const UpdateServerSchema: z.ZodObject<Omit<{
    name: z.ZodOptional<z.ZodString>;
    ownerId: z.ZodOptional<z.ZodString>;
    runtime: z.ZodOptional<z.ZodEnum<["nodejs", "python", "custom"]>>;
    startupExecutable: z.ZodOptional<z.ZodString>;
    startupArguments: z.ZodOptional<z.ZodDefault<z.ZodArray<z.ZodEffects<z.ZodString, string, string>, "many">>>;
    environmentJson: z.ZodOptional<z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodString>>>;
    allocatedPort: z.ZodOptional<z.ZodOptional<z.ZodNumber>>;
    memoryLimitMb: z.ZodOptional<z.ZodDefault<z.ZodNumber>>;
    cpuLimitPct: z.ZodOptional<z.ZodDefault<z.ZodNumber>>;
    diskLimitMb: z.ZodOptional<z.ZodDefault<z.ZodNumber>>;
}, "ownerId">, "strip", z.ZodTypeAny, {
    name?: string | undefined;
    runtime?: "nodejs" | "python" | "custom" | undefined;
    startupExecutable?: string | undefined;
    startupArguments?: string[] | undefined;
    environmentJson?: Record<string, string> | undefined;
    allocatedPort?: number | undefined;
    memoryLimitMb?: number | undefined;
    cpuLimitPct?: number | undefined;
    diskLimitMb?: number | undefined;
}, {
    name?: string | undefined;
    runtime?: "nodejs" | "python" | "custom" | undefined;
    startupExecutable?: string | undefined;
    startupArguments?: string[] | undefined;
    environmentJson?: Record<string, string> | undefined;
    allocatedPort?: number | undefined;
    memoryLimitMb?: number | undefined;
    cpuLimitPct?: number | undefined;
    diskLimitMb?: number | undefined;
}>;
export type UpdateServerInput = z.infer<typeof UpdateServerSchema>;
export declare const FilePathSchema: z.ZodObject<{
    path: z.ZodEffects<z.ZodString, string, string>;
}, "strip", z.ZodTypeAny, {
    path: string;
}, {
    path: string;
}>;
export declare const RenameSchema: z.ZodObject<{
    oldPath: z.ZodString;
    newPath: z.ZodString;
}, "strip", z.ZodTypeAny, {
    oldPath: string;
    newPath: string;
}, {
    oldPath: string;
    newPath: string;
}>;
export declare const CreateFileSchema: z.ZodObject<{
    path: z.ZodString;
    content: z.ZodString;
}, "strip", z.ZodTypeAny, {
    path: string;
    content: string;
}, {
    path: string;
    content: string;
}>;
export declare const InstallPackageSchema: z.ZodObject<{
    runtime: z.ZodEnum<["nodejs", "python"]>;
    packageName: z.ZodString;
}, "strip", z.ZodTypeAny, {
    runtime: "nodejs" | "python";
    packageName: string;
}, {
    runtime: "nodejs" | "python";
    packageName: string;
}>;
export type InstallPackageInput = z.infer<typeof InstallPackageSchema>;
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
export interface WsConsoleOutput {
    type: 'stdout' | 'stderr';
    data: string;
    timestamp: string;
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
export interface ServerStats {
    serverId: string;
    pid: number | null;
    status: ServerStatus;
    cpuPercent: number | null;
    memoryMb: number | null;
    uptimeSeconds: number | null;
    restartCount: number;
}
export interface CapabilityReport {
    cgroupsAvailable: boolean;
    cgroupsWritable: boolean;
    procAvailable: boolean;
    ulimitAvailable: boolean;
    hardLimitsEnforceable: boolean;
    warnings: string[];
}
//# sourceMappingURL=index.d.ts.map