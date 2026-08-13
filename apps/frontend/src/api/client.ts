/**
 * API client — centralized fetch wrapper with CSRF token handling.
 */

const API_BASE = '';

function getCookie(name: string): string | undefined {
  return document.cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(name + '='))
    ?.split('=')[1];
}

interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | undefined>;
}

async function apiFetch<T>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const { body, params, ...rest } = options;

  let url = `${API_BASE}${path}`;
  if (params) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) q.set(k, v);
    }
    const qs = q.toString();
    if (qs) url += '?' + qs;
  }

  const headers: Record<string, string> = {
    ...(rest.headers as Record<string, string>),
  };

  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  // Attach CSRF token to mutating requests
  const method = (rest.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = getCookie('csrf-token');
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }

  const response = await fetch(url, {
    ...rest,
    credentials: 'include',
    headers,
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));

  if (!response.ok) {
    throw new ApiError(data.error || `HTTP ${response.status}`, response.status, data.code);
  }

  return data;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export const auth = {
  login: (username: string, password: string) =>
    apiFetch<{ ok: true; data: { user: User; csrfToken: string } }>('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    }),

  logout: () =>
    apiFetch('/api/auth/logout', { method: 'POST' }),

  me: () =>
    apiFetch<{ ok: true; data: User }>('/api/auth/me'),
};

// ─── Servers ─────────────────────────────────────────────────────────────────

export const servers = {
  list: () => apiFetch<{ ok: true; data: Server[] }>('/api/servers'),

  get: (id: string) => apiFetch<{ ok: true; data: Server }>(`/api/servers/${id}`),

  start: (id: string) =>
    apiFetch(`/api/servers/${id}/start`, { method: 'POST' }),

  stop: (id: string) =>
    apiFetch(`/api/servers/${id}/stop`, { method: 'POST' }),

  restart: (id: string) =>
    apiFetch(`/api/servers/${id}/restart`, { method: 'POST' }),

  kill: (id: string) =>
    apiFetch(`/api/servers/${id}/kill`, { method: 'POST' }),

  stats: (id: string) =>
    apiFetch<{ ok: true; data: ServerStats }>(`/api/servers/${id}/stats`),
};

// ─── Admin ───────────────────────────────────────────────────────────────────

export const admin = {
  getUsers: () => apiFetch<{ ok: true; data: User[] }>('/api/admin/users'),

  createUser: (data: CreateUserInput) =>
    apiFetch<{ ok: true; data: User }>('/api/admin/users', { method: 'POST', body: data }),

  updateUser: (id: string, data: Partial<CreateUserInput>) =>
    apiFetch<{ ok: true; data: User }>(`/api/admin/users/${id}`, { method: 'PATCH', body: data }),

  deleteUser: (id: string) =>
    apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' }),

  getServers: () => apiFetch<{ ok: true; data: Server[] }>('/api/admin/servers'),

  createServer: (data: CreateServerInput) =>
    apiFetch<{ ok: true; data: Server }>('/api/admin/servers', { method: 'POST', body: data }),

  updateServer: (id: string, data: Partial<CreateServerInput>) =>
    apiFetch<{ ok: true; data: Server }>(`/api/admin/servers/${id}`, { method: 'PATCH', body: data }),

  deleteServer: (id: string) =>
    apiFetch(`/api/admin/servers/${id}`, { method: 'DELETE' }),

  getDashboard: () =>
    apiFetch<{ ok: true; data: DashboardData }>('/api/admin/dashboard'),

  getAuditLogs: (page = 1, limit = 50) =>
    apiFetch<{ ok: true; data: AuditLogsData }>('/api/admin/audit-logs', {
      params: { page: String(page), limit: String(limit) },
    }),
};

// ─── Files ───────────────────────────────────────────────────────────────────

export const files = {
  list: (serverId: string, path?: string) =>
    apiFetch<{ ok: true; data: FileEntry[] }>(`/api/servers/${serverId}/files`, {
      params: { path },
    }),

  read: (serverId: string, path: string) =>
    apiFetch<{ ok: true; data: { content: string } }>(`/api/servers/${serverId}/files/read`, {
      params: { path },
    }),

  write: (serverId: string, path: string, content: string) =>
    apiFetch(`/api/servers/${serverId}/files`, {
      method: 'PUT',
      body: { path, content },
    }),

  createFile: (serverId: string, path: string) =>
    apiFetch(`/api/servers/${serverId}/files/create`, {
      method: 'POST',
      body: { path },
    }),

  mkdir: (serverId: string, path: string) =>
    apiFetch(`/api/servers/${serverId}/files/mkdir`, {
      method: 'POST',
      body: { path },
    }),

  delete: (serverId: string, path: string) =>
    apiFetch(`/api/servers/${serverId}/files`, {
      method: 'DELETE',
      params: { path },
    }),

  rename: (serverId: string, oldPath: string, newPath: string) =>
    apiFetch(`/api/servers/${serverId}/files/rename`, {
      method: 'POST',
      body: { oldPath, newPath },
    }),

  downloadUrl: (serverId: string, path: string) =>
    `/api/servers/${serverId}/files/download?path=${encodeURIComponent(path)}`,

  upload: (serverId: string, formData: FormData, dir?: string) => {
    let url = `/api/servers/${serverId}/files/upload`;
    if (dir) url += `?dir=${encodeURIComponent(dir)}`;
    const csrf = getCookie('csrf-token');
    return fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: csrf ? { 'X-CSRF-Token': csrf } : {},
      body: formData,
    }).then((r) => r.json());
  },
};

// ─── Types ───────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  username: string;
  email: string;
  role: 'ADMIN' | 'CLIENT';
  active: boolean;
  createdAt: string;
}

export interface Server {
  id: string;
  name: string;
  ownerId: string;
  owner?: { id: string; username: string };
  runtime: string;
  startupExecutable: string;
  startupArguments: string;   // JSON string
  workingDirectory: string;
  environmentJson: string;    // JSON string
  allocatedPort: number | null;
  memoryLimitMb: number;
  cpuLimitPct: number;
  diskLimitMb: number;
  status: string;
  pid: number | null;
  restartCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ServerStats {
  serverId: string;
  pid: number | null;
  status: string;
  cpuPercent: number | null;
  memoryMb: number | null;
  uptimeSeconds: number | null;
  restartCount: number;
  diskMb?: number;
}

export interface FileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
  modifiedAt: string;
  isSymlink: boolean;
}

export interface CreateUserInput {
  username: string;
  email: string;
  password: string;
  role: 'ADMIN' | 'CLIENT';
}

export interface CreateServerInput {
  name: string;
  ownerId: string;
  runtime: string;
  startupExecutable: string;
  startupArguments: string[];
  environmentJson: Record<string, string>;
  allocatedPort?: number;
  memoryLimitMb: number;
  cpuLimitPct: number;
  diskLimitMb: number;
}

export interface DashboardData {
  totalUsers: number;
  totalServers: number;
  runningServers: number;
  stoppedServers: number;
  crashedServers: number;
  capabilities: {
    hardLimitsEnforceable: boolean;
    warnings: string[];
  };
}

export interface AuditLogsData {
  logs: AuditLog[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface AuditLog {
  id: string;
  userId: string | null;
  user: { id: string; username: string } | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: string;
  createdAt: string;
}
