#!/usr/bin/env bash
# stop.sh — Stop the Hosting Panel

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PID_FILE="$PROJECT_ROOT/data/panel.pid"

if [ ! -f "$PID_FILE" ]; then
  echo "[panel] Not running (no PID file found)"
  exit 0
fi

PID=$(cat "$PID_FILE")

if ! kill -0 "$PID" 2>/dev/null; then
  echo "[panel] Not running (PID $PID not found)"
  rm -f "$PID_FILE"
  exit 0
fi

echo "[panel] Stopping PID $PID..."
kill -SIGTERM "$PID"

# Wait up to 15 seconds for graceful shutdown
for i in $(seq 1 15); do
  if ! kill -0 "$PID" 2>/dev/null; then
    break
  fi
  sleep 1
done

if kill -0 "$PID" 2>/dev/null; then
  echo "[panel] Graceful stop timed out, sending SIGKILL..."
  kill -SIGKILL "$PID" 2>/dev/null || true
fi

rm -f "$PID_FILE"
echo "[panel] Stopped."
