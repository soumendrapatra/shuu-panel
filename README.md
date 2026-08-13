# HostPanel — Lightweight Hosting Control Panel (No Docker)

A production-style web hosting panel for managing Node.js and Python servers **without Docker, systemd, or containers**. Every hosted server runs as a direct Linux child process via `child_process.spawn()`.

> ⚡ Inspired by Pterodactyl Panel — built for environments where Docker is unavailable (CoCalc, shared hosting, restricted containers)

---

## ✨ Features

- **Multi-user** with Admin and Client roles
- **Real-time console** (WebSocket) with timestamped stdout/stderr
- **Full file manager** with Monaco code editor
- **Start / Stop / Restart / Kill** servers
- **Node.js and Python** server support
- **Port allocation** from configurable range
- **Audit logging** of all actions
- **Path traversal protection** on every file operation
- **Secure session auth** with HTTP-only cookies + CSRF protection
- **Rate limiting** and security headers

---

## 🚀 Quick Start

### Prerequisites

- Node.js >= 18
- npm >= 8
- Python 3 (optional, for Python servers)
- Ubuntu 22.04+ (or any Linux — CoCalc compatible)

### Installation

```bash
# Clone or copy this project to your server
cd panel-kustom

# Run the installer
bash scripts/install.sh
```

The installer will:
1. Check Node.js, npm, Python
2. Create directories
3. Install npm dependencies
4. Generate Prisma client
5. Run database migrations
6. Build frontend (Vite)
7. Build backend (TypeScript)
8. Prompt to create the first admin account

### Start the panel

```bash
# Start in background
bash scripts/start.sh

# Check status
bash scripts/status.sh

# Stop
bash scripts/stop.sh

# Restart
bash scripts/restart.sh
```

The panel will be available at `http://localhost:3000` (configurable via `PORT` in `.env`).

---

## ⚙️ Configuration

Copy `.env.example` to `.env` and edit:

```env
PORT=3000
HOST=0.0.0.0
DATABASE_URL=file:./data/panel.db
SERVER_ROOT=/opt/hosting-panel/servers
SESSION_SECRET=your-64-char-random-secret-here
PORT_RANGE_START=10000
PORT_RANGE_END=20000
MAX_UPLOAD_MB=512
PROCESS_STOP_TIMEOUT=10
CORS_ORIGIN=http://localhost:5173
```

> **Security**: Always change `SESSION_SECRET` to a long random string before production use!

---

## 👤 User Management

### Create admin (first time)
The installer prompts for admin credentials. Or run manually:
```bash
npm run db:seed --workspace=apps/backend
```

### Create client users
Log in as admin → Admin → Users → Create User

---

## 🖥️ Creating Servers

### Node.js Server
- Log in as admin → Admin → Servers → Create Server
- Runtime: Node.js
- Executable: `node`
- Arguments: `index.js`
- Upload `index.js` via the File Manager

### Python Server
- Runtime: Python
- Executable: `python3`
- Arguments: `main.py`
- Upload `main.py` via the File Manager

### Starting a server
1. Go to Servers → click server name
2. Click **Start** button
3. Switch to **Console** tab to see output

---

## 🔌 CoCalc Compatibility

This panel is specifically designed for CoCalc and similar environments:

- ✅ No Docker required
- ✅ No systemd required
- ✅ No privileged processes
- ✅ Works without public IP (use CoCalc's URL proxy)
- ✅ Runs as regular user processes

### Port access in CoCalc

CoCalc proxies ports via `https://cocalc.com/[project-id]/server/[port]/`.

Configure servers with ports in your range (default 10000–20000) and access them via CoCalc's proxy.

---

## 🔒 Security Model

See [docs/SECURITY.md](docs/SECURITY.md) for full details.

Key protections:
- Argon2id password hashing
- HTTP-only session cookies
- CSRF double-submit cookie protection
- Path traversal prevention on every file operation
- Symlink attack protection
- Input validation with Zod on all routes
- Rate limiting on all endpoints
- Authorization checks server-side (never trust frontend)
- Audit log of all admin/user actions

### ⚠️ Limitations (No Docker)

| Feature | Status |
|---------|--------|
| Process isolation | ❌ No namespace isolation (no Docker) |
| Filesystem isolation | ✅ Path jailing (software only) |
| Network isolation | ❌ Processes share host network |
| Memory limits | ❌ Not enforced without writable cgroups |
| CPU limits | ❌ Not enforced without writable cgroups |
| Disk limits | ⚠️ Informational (no quota enforcement) |

**Do not host untrusted code** without additional OS-level isolation (Linux namespaces, seccomp, etc.).

---

## 🏗️ Architecture

```
apps/
  backend/          Fastify + TypeScript API
    src/
      auth/         Session-based auth
      servers/      Server CRUD + lifecycle
      process-manager/  child_process.spawn()
      files/        Safe file manager
      ports/        Port allocator
      console/      WebSocket relay
      resources/    /proc monitoring
      security/     safePath(), CSRF
      audit/        Audit logging
  frontend/         Vite + React SPA
    src/
      auth/
      pages/
      components/
      api/
packages/
  shared/           Zod schemas + TypeScript types
prisma/
  schema.prisma     SQLite schema
scripts/
  install.sh
  start.sh / stop.sh / restart.sh / status.sh
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for details.

---

## 🧪 Tests

```bash
npm test --workspace=apps/backend
```

Tests cover:
- Path traversal prevention
- Symlink attack prevention
- Package name injection prevention
- Schema validation

---

## 📝 Development

```bash
# Start backend in watch mode
npm run dev:backend

# Start frontend dev server (with HMR + API proxy)
npm run dev:frontend
```

Frontend dev server: `http://localhost:5173`
Backend API: `http://localhost:3000`
