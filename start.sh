#!/usr/bin/env bash
# Wrapper to delegate start command to scripts/start.sh
exec bash scripts/start.sh "$@"
