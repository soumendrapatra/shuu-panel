import 'dotenv/config';
export declare const config: {
    readonly port: number;
    readonly host: string;
    readonly nodeEnv: string;
    readonly databaseUrl: string;
    readonly serverRoot: string;
    readonly portRangeStart: number;
    readonly portRangeEnd: number;
    readonly sessionSecret: string;
    readonly maxUploadMb: number;
    readonly defaultMemoryMb: number;
    readonly defaultCpuPct: number;
    readonly defaultDiskMb: number;
    readonly processStopTimeout: number;
    readonly corsOrigin: string;
    readonly isProduction: boolean;
};
export declare function ensureDirectories(): void;
//# sourceMappingURL=config.d.ts.map