# Architecture Guide — HostPanel

This document outlines the software design, process model, and codebase architecture of HostPanel.

## System Overview

HostPanel is a lightweight web hosting control panel designed for environments where container runtimes (like Docker/Podman) or system service managers (like systemd) are unavailable or cannot be run due to permission limitations (e.g. inside a CoCalc project container).

Unlike traditional hosting panels (like Pterodactyl) that manage application runtimes inside container namespaces, HostPanel manages applications directly as **ordinary Linux child processes**.

```mermaid
graph TD
    Client[Web UI / Browser] <-->|HTTP/WS| Fastify[Fastify Backend API]
    Fastify <-->|ORM| SQLite[(SQLite Database)]
    Fastify -->|processManager| PM[Process Manager Module]
    PM -->|spawn child| NodeSrv[Client Node.js Server]
    PM -->|spawn child| PySrv[Client Python Server]
    PM -->|spawn child| CustomSrv[Client Custom Server]
    NodeSrv -.->|stdout/stderr| PM
    PySrv -.->|stdout/stderr| PM
```

---

## 1. Process Management (`process-manager`)

Process management is the core of HostPanel, utilizing Node.js `child_process.spawn()`.

### Spawn Safety
- **No Shell Expansion**: Every child process is spawned with `shell: false`. Arguments are parsed from JSON arrays and passed explicitly. This eliminates shell injection vulnerabilities.
- **Process Registry**: Processes are registered using their unique database Server ID, preventing PID reuse attacks (since Linux reuses PIDs, we verify the registered child instance is still active before sending signals).
- **Environment Isolation**: A separate environment object is constructed for the process, inheriting from standard variables but overriding variables configured by the client.

### Lifecycle Flow
1. **Start**: Verify server state is not `RUNNING`, resolve directories, fetch executable path, verify port and directory, call `spawn(executable, args, options)`. Stream stdout/stderr outputs to active WebSocket listeners. Save the PID.
2. **Stop**: Send `SIGTERM` to the process. If it does not exit within the timeout configured in `PROCESS_STOP_TIMEOUT` (default: 10s), escalate to `SIGKILL`.
3. **Kill**: Immediately send `SIGKILL`.
4. **Status**: Track via process events (`close`, `error`) and save states (`RUNNING`, `STARTING`, `STOPPED`, `CRASHED`).

---

## 2. Capability Detection & Resource Limits

Because the application runs as a normal process without kernel isolation (cgroups, network namespaces, etc.), standard Docker-style hardware limits may not be hard-enforceable.

HostPanel handles this with **Capability Detection**:

1. At startup, the panel scans:
   - Writability of `/sys/fs/cgroup`
   - Read accessibility of `/proc/version`
   - Availability of `ulimit`
2. If cgroup controllers are not writable (common in restricted containers), the panel flags this internally and reports:
   `Hard resource limits are NOT enforceable in this environment.`
3. If limits are disabled, CPU/RAM configuration settings serve as informational constraints only. CPU/Memory usage are monitored on a best-effort basis via `/proc` reading using the `pidusage` package.

---

## 3. Directory Structure and Path Security

Since user code runs directly on the host, file path sanitization is critical to prevent malicious clients from reading host files or files of other servers.

### Directory layout:
```
/opt/hosting-panel/
  app/              # HostPanel source code & builds
  data/             # SQLite databases and state files
  servers/          # Root directory for client servers
    srv_cuid1/      # Directory for server 1 (owner A)
    srv_cuid2/      # Directory for server 2 (owner B)
  logs/             # HostPanel application logs
```

### Safe Path Guard
Every single file operation API verifies path parameters using a centralized helper `safePath(serverRoot, relativePath)`.
- It resolves the real absolute path using `path.resolve(serverRoot, relativePath)`.
- It checks that the resolved absolute path starts with the exact server root directory prefix.
- It detects and rejects null bytes (`\0`), directory traversal strings (`../`), and resolves symlinks to ensure they do not point outside the server directory.

---

## 4. WebSocket Console Protocol

Real-time terminal feedback is established via native WebSockets:

- When a client opens a server console, a connection is made to `/ws/servers/:id/console`.
- Session details are retrieved from cookies to authenticate the connection.
- HostPanel sends the last 500 lines of stdout/stderr logs stored in a memory-based ring buffer.
- Live stdout/stderr outputs are written to the WebSocket as they are received from the spawned process.
- The client can write strings to the socket (e.g. typing a command in the terminal), which the backend relays directly to the process's standard input (`stdin`).
- Exit codes and signals are immediately streamed to the client when the process exits.

---

## 5. Directory & File Overview

- `apps/backend/src/`
  - `auth/`: Handles secure cookie-based session generation, argon2 password hashing, and logout.
  - `servers/`: CRUD operations for servers and package installations (`npm`/`pip`).
  - `process-manager/`: Core lifecycle spawn logic.
  - `files/`: Safe file browser, downloader, and multipart streamer.
  - `ports/`: Thread-safe allocation of ports within configuration limits.
  - `console/`: Relays WebSocket traffic between terminal and standard streams.
  - `resources/`: Performance monitoring and capability detection.
  - `security/`: Path traversal checks, symlink validation, and CSRF protection.
  - `audit/`: Records actions (e.g. server creation, stopped, packages installed) to the audit log.
- `apps/frontend/src/`
  - `auth/`: Authentication contexts and login page.
  - `pages/`: Console views, file management UI, admin dashboard, server details, and audit logs.
  - `components/`: UI elements like standard buttons, tables, alerts, terminal screens, and modals.
- `packages/shared/src/`
  - Defines schemas and type interfaces shared between backend APIs and frontend components using Zod.
