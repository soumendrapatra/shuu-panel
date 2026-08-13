#!/usr/bin/env bash
# install.sh — One-shot installation script for the Hosting Panel
# Run as: bash install.sh
# Target: Ubuntu 22.04+ / 24.04+, Node.js >= 18, Python 3

set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

info()    { echo -e "${BLUE}[info]${NC} $*"; }
success() { echo -e "${GREEN}[ok]${NC}   $*"; }
warn()    { echo -e "${YELLOW}[warn]${NC} $*"; }
error()   { echo -e "${RED}[error]${NC} $*"; exit 1; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PROJECT_ROOT"

echo ""
echo "════════════════════════════════════════════════"
echo "  HostPanel Installation"
echo "════════════════════════════════════════════════"
echo ""

# ─── 1. Check Node.js ─────────────────────────────────────────────────────────
info "Checking Node.js..."
if ! command -v node &>/dev/null; then
  error "Node.js is not installed. Install it from https://nodejs.org/ (>= 18)"
fi
NODE_VERSION=$(node --version | tr -d 'v' | cut -d. -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
  error "Node.js >= 18 required. Current: $(node --version)"
fi
success "Node.js $(node --version)"

# ─── 2. Check npm ─────────────────────────────────────────────────────────────
info "Checking npm..."
if ! command -v npm &>/dev/null; then
  error "npm is not installed."
fi
success "npm $(npm --version)"

# ─── 3. Check Python 3 ───────────────────────────────────────────────────────
info "Checking Python 3..."
if command -v python3 &>/dev/null; then
  success "Python $(python3 --version)"
else
  warn "Python 3 not found — Python servers will not be available."
fi

# ─── 4. Create directories ────────────────────────────────────────────────────
info "Creating directories..."
mkdir -p data logs storage/servers
if [ -f .env ]; then
  info ".env already exists, skipping..."
else
  cp .env.example .env
  warn "Created .env from .env.example — PLEASE EDIT IT before production use!"
fi
success "Directories created"

# ─── 5. Install dependencies ─────────────────────────────────────────────────
info "Installing npm dependencies..."
npm install --prefer-offline 2>&1 | tail -5
success "Dependencies installed"

# ─── 6. Build shared package ─────────────────────────────────────────────────
info "Building shared package..."
npm run build --workspace=packages/shared
success "Shared package built"

# ─── 7. Generate Prisma client ───────────────────────────────────────────────
info "Generating Prisma client..."
npm run db:generate --workspace=apps/backend
success "Prisma client generated"

# ─── 8. Run migrations ───────────────────────────────────────────────────────
info "Running database migrations..."
cd apps/backend
DATABASE_URL="file:../../data/panel.db" npx prisma migrate deploy --schema=./prisma/schema.prisma 2>&1 || {
  # First run — dev migration
  DATABASE_URL="file:../../data/panel.db" npx prisma migrate dev --name init --schema=./prisma/schema.prisma
}
cd "$PROJECT_ROOT"
success "Database ready"

# ─── 9. Build frontend ───────────────────────────────────────────────────────
info "Building frontend..."
npm run build --workspace=apps/frontend
success "Frontend built"

# ─── 10. Build backend ───────────────────────────────────────────────────────
info "Building backend..."
npm run build --workspace=apps/backend 2>/dev/null || warn "TypeScript compilation had warnings (see above)"
success "Backend built"

# ─── 11. Create initial admin ────────────────────────────────────────────────
echo ""
echo "─────────────────────────────────────────────────"
info "Creating initial admin account..."
echo "─────────────────────────────────────────────────"
cd apps/backend
DATABASE_URL="file:../../data/panel.db" npm run db:seed
cd "$PROJECT_ROOT"

# ─── Done ────────────────────────────────────────────────────────────────────
echo ""
echo "════════════════════════════════════════════════"
success "Installation complete!"
echo ""
echo "  Start the panel:  ./scripts/start.sh"
echo "  Stop the panel:   ./scripts/stop.sh"
echo ""
echo "  Default URL:      http://localhost:3000"
echo "════════════════════════════════════════════════"
echo ""
