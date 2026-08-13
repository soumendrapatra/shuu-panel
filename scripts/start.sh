#!/usr/bin/env bash
# start.sh — Start the Hosting Panel

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_FILE="$PROJECT_ROOT/data/panel.pid"
LOG_FILE="$PROJECT_ROOT/logs/panel.log"

cd "$PROJECT_ROOT"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    echo "[panel] Already running with PID $PID"
    exit 0
  else
    rm -f "$PID_FILE"
  fi
fi

if [ ! -f "apps/backend/dist/index.js" ]; then
  echo "[panel] Backend not built. Run ./scripts/install.sh first."
  exit 1
fi

if [ ! -f ".env" ]; then
  echo "[panel] .env not found. Copy .env.example to .env and configure it."
  exit 1
fi

# Run database migrations before starting
cd apps/backend
npx prisma migrate deploy --schema=./prisma/schema.prisma 2>/dev/null || true
cd "$PROJECT_ROOT"

echo "[panel] Starting Hosting Panel..."
mkdir -p logs data storage/servers

# Start in background
nohup node apps/backend/dist/index.js >> "$LOG_FILE" 2>&1 &
PANEL_PID=$!

echo "$PANEL_PID" > "$PID_FILE"

sleep 1
if kill -0 "$PANEL_PID" 2>/dev/null; then
  PORT=$(grep "^PORT=" .env | cut -d= -f2 || echo 3000)
  echo "[panel] Started with PID $PANEL_PID"
  echo "[panel] Panel URL: http://localhost:${PORT:-3000}"
  echo "[panel] Log: $LOG_FILE"
else
  echo "[panel] Failed to start. Check $LOG_FILE for errors."
  rm -f "$PID_FILE"
  exit 1
fi
