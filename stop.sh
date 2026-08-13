#!/usr/bin/env bash
# Wrapper to delegate stop command to scripts/stop.sh
exec bash scripts/stop.sh "$@"
