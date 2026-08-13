# Installation Guide — HostPanel

This guide provides instructions on how to install, configure, and run the Hosting Panel in your environment (e.g. standard Ubuntu server or CoCalc container).

## Prerequisites

Ensure the target system meets these requirements:

- **OS**: Ubuntu 22.04 LTS / 24.04 LTS / 26.04 LTS (or any Linux distribution)
- **Node.js**: Version >= 18.x (v24.x supported)
- **npm**: Version >= 8.x
- **Python**: Version 3 (optional, required if python servers are created)
- **Database**: SQLite (built-in, no installation required)
- **Privileges**: Normal user (no root or systemd privileges required)

---

## Step 1: Clean Installation

Clone or copy the panel codebase into your desired directory on the hosting server:

```bash
cd /opt/hosting-panel/app
```

Then, run the automated installation script:

```bash
bash scripts/install.sh
```

### What the installer does:
1. **Checks Prerequisites**: Validates node, npm, and python versions.
2. **Creates Directories**: Prepares directories for database (`data/`), log files (`logs/`), and hosted servers (`storage/servers/`).
3. **Installs Dependencies**: Resolves npm workspaces and packages.
4. **Builds Packages**: Compiles the shared definitions, frontend SPA, and backend API.
5. **Prepares Database**: Runs Prisma schema push/migrations to initialize SQLite database (`data/panel.db`).
6. **Creates Initial Admin**: Prompts you to set up the first administrator credentials interactively.

---

## Step 2: Configuration (`.env`)

At installation, a default `.env` configuration is created. You can customize it:

```env
# Application Port and Host
PORT=3000
HOST=0.0.0.0

# Database Connection (SQLite)
DATABASE_URL=file:./data/panel.db

# Storage root for all client server files
SERVER_ROOT=/opt/hosting-panel/servers

# Session Secret (Always change this to a long random secret)
SESSION_SECRET=your-custom-session-secret-at-least-64-chars-long

# Allocatable Port Range for Hosted Servers
PORT_RANGE_START=10000
PORT_RANGE_END=20000

# File upload limits
MAX_UPLOAD_MB=512

# Default client server limits (hard cgroups may not be enforceable)
DEFAULT_MEMORY_MB=512
DEFAULT_CPU_PERCENT=100
DEFAULT_DISK_MB=2048

# Graceful stop timeout in seconds
PROCESS_STOP_TIMEOUT=10

# CORS whitelist origin (dev vs production SPA url)
CORS_ORIGIN=http://localhost:5173
```

---

## Step 3: Running the Panel

The control panel processes run in the background as direct Linux processes. We provide wrapper scripts in the root directory for easy management:

### Start the panel
```bash
./start.sh
```
This spawns the backend Fastify server in the background and saves its PID to `data/panel.pid`. Logs are written to `logs/panel.log`.

### Check panel status
```bash
./status.sh
```
Prints whether the panel is running, its PID, and log details.

### Stop the panel
```bash
./stop.sh
```
Gracefully stops the backend process and terminates any running server processes spawned by the panel to clean up resources.

### Restart the panel
```bash
./restart.sh
```
Stops the panel and starts it again.

---

## CoCalc / Multi-User URL Access

In a CoCalc environment, standard ports are not directly exposed to the internet. CoCalc proxies port access via:

`https://cocalc.com/<project-id>/server/<port>/`

1. Start the panel on `PORT=3000`.
2. Connect to the UI via `https://cocalc.com/<project-id>/server/3000/`.
3. In the panel, when creating user servers, allocate ports within the `PORT_RANGE_START` and `PORT_RANGE_END` range (e.g., 10000-20000). Clients can access their running servers using the URL format above with their allocated port.
