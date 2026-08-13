import 'dotenv/config';
import path from 'path';
import fs from 'fs';

// Resolve SERVER_ROOT relative to CWD if not absolute
const rawRoot = process.env.SERVER_ROOT || './storage/servers';
const serverRoot = path.isAbsolute(rawRoot)
  ? rawRoot
  : path.resolve(process.cwd(), rawRoot);

export const config = {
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
} as const;

// Ensure critical directories exist
export function ensureDirectories() {
  const dirs = [
    serverRoot,
    path.resolve(process.cwd(), 'data'),
    path.resolve(process.cwd(), 'logs'),
  ];
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
