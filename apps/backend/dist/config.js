"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.config = void 0;
exports.ensureDirectories = ensureDirectories;
require("dotenv/config");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
// Resolve SERVER_ROOT relative to CWD if not absolute
const rawRoot = process.env.SERVER_ROOT || './storage/servers';
const serverRoot = path_1.default.isAbsolute(rawRoot)
    ? rawRoot
    : path_1.default.resolve(process.cwd(), rawRoot);
exports.config = {
    port: parseInt(process.env.PORT || '3000', 10),
    host: process.env.HOST || '0.0.0.0',
    nodeEnv: process.env.NODE_ENV || 'development',
    databaseUrl: process.env.DATABASE_URL || 'file:./data/panel.db',
    serverRoot,
    portRangeStart: parseInt(process.env.PORT_RANGE_START || '10000', 10),
    portRangeEnd: parseInt(process.env.PORT_RANGE_END || '20000', 10),
    sessionSecret: process.env.SESSION_SECRET || 'CHANGE_ME_VERY_INSECURE',
    maxUploadMb: parseInt(process.env.MAX_UPLOAD_MB || '512', 10),
    defaultMemoryMb: parseInt(process.env.DEFAULT_MEMORY_MB || '512', 10),
    defaultCpuPct: parseInt(process.env.DEFAULT_CPU_PERCENT || '100', 10),
    defaultDiskMb: parseInt(process.env.DEFAULT_DISK_MB || '2048', 10),
    processStopTimeout: parseInt(process.env.PROCESS_STOP_TIMEOUT || '10', 10),
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    isProduction: process.env.NODE_ENV === 'production',
};
// Ensure critical directories exist
function ensureDirectories() {
    const dirs = [
        serverRoot,
        path_1.default.resolve(process.cwd(), 'data'),
        path_1.default.resolve(process.cwd(), 'logs'),
    ];
    for (const dir of dirs) {
        fs_1.default.mkdirSync(dir, { recursive: true });
    }
}
//# sourceMappingURL=config.js.map