#!/usr/bin/env bash
# status.sh — Check Hosting Panel status

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_FILE="$PROJECT_ROOT/data/panel.pid"
LOG_FILE="$PROJECT_ROOT/logs/panel.log"

if [ ! -f "$PID_FILE" ]; then
  echo "[panel] Status: STOPPED (no PID file)"
  exit 1
fi

PID=$(cat "$PID_FILE")

if kill -0 "$PID" 2>/dev/null; then
  echo "[panel] Status: RUNNING (PID $PID)"
  echo "[panel] Log: $LOG_FILE"
  echo "[panel] Last 10 log lines:"
  tail -n 10 "$LOG_FILE" 2>/dev/null || echo "  (no log yet)"
  exit 0
else
  echo "[panel] Status: STOPPED (PID $PID not found)"
  rm -f "$PID_FILE"
  exit 1
fi
