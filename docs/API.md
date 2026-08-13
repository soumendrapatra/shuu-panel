# API Reference — HostPanel

Base URL: `http://localhost:3000`

All endpoints return:
```json
{ "ok": true, "data": ... }
// or
{ "ok": false, "error": "message", "code": "ERROR_CODE" }
```

## Authentication

### POST /api/auth/login
Login and receive a session cookie.
```json
// Body
{ "username": "string", "password": "string" }
// Response
{ "ok": true, "data": { "user": {...}, "csrfToken": "string" } }
```

### POST /api/auth/logout
Requires: session cookie
Clears session and cookies.

### GET /api/auth/me
Requires: session cookie
Returns: current user info.

### GET /api/auth/csrf
Returns a new CSRF token (also sets csrf-token cookie).

---

## Servers (Client + Admin)

### GET /api/servers
List servers accessible to the current user (all for admin, own for client).

### GET /api/servers/:id
Get single server details.

### POST /api/servers/:id/start
Start the server process.

### POST /api/servers/:id/stop
Graceful stop (SIGTERM → SIGKILL).

### POST /api/servers/:id/restart
Stop then start.

### POST /api/servers/:id/kill
Immediate SIGKILL.

### GET /api/servers/:id/stats
```json
{
  "serverId": "...",
  "pid": 1234,
  "status": "RUNNING",
  "cpuPercent": 2.3,
  "memoryMb": 45,
  "uptimeSeconds": 3600,
  "restartCount": 0,
  "diskMb": 12
}
```

---

## Files

### GET /api/servers/:id/files?path=dir
List directory contents.

### GET /api/servers/:id/files/read?path=file.js
Read text file content.

### PUT /api/servers/:id/files
```json
{ "path": "file.js", "content": "..." }
```
Write/update text file.

### POST /api/servers/:id/files/create
```json
{ "path": "newfile.js" }
```

### POST /api/servers/:id/files/mkdir
```json
{ "path": "src/utils" }
```

### DELETE /api/servers/:id/files?path=file.js
Delete file or directory.

### POST /api/servers/:id/files/rename
```json
{ "oldPath": "old.js", "newPath": "new.js" }
```

### GET /api/servers/:id/files/download?path=file.js
Stream file download.

### POST /api/servers/:id/files/upload?dir=optional/subdir
Multipart form upload (field name: `file`).

---

## Packages

### POST /api/servers/:id/packages/install
```json
{ "runtime": "nodejs", "packageName": "express" }
// or
{ "runtime": "python", "packageName": "requests" }
```

---

## Admin

### GET /api/admin/users
### POST /api/admin/users
### PATCH /api/admin/users/:id
### DELETE /api/admin/users/:id

### GET /api/admin/servers
### POST /api/admin/servers
### PATCH /api/admin/servers/:id
### DELETE /api/admin/servers/:id

### GET /api/admin/dashboard
### GET /api/admin/audit-logs?page=1&limit=50

### GET /api/capabilities
Returns: cgroup availability, /proc availability, hard limit enforceability.

---

## WebSocket Console

### WS /ws/servers/:id/console

Connect with session cookie. Messages are JSON.

**Server → Client:**
```json
{ "type": "stdout", "data": "Hello world\n", "timestamp": "ISO8601" }
{ "type": "stderr", "data": "Error: ...\n", "timestamp": "ISO8601" }
{ "type": "status", "status": "RUNNING", "exitCode": null, "signal": null }
{ "type": "connected", "serverId": "...", "serverName": "...", "status": "RUNNING" }
```

**Client → Server:**
```json
{ "type": "stdin", "data": "your command\n" }
{ "type": "ping" }
```

Close codes:
- `4001` — Not authenticated
- `4003` — Forbidden (not owner)
- `4004` — Server not found
