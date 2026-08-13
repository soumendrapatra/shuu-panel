#!/usr/bin/env bash
# Wrapper to delegate restart command to scripts/restart.sh
exec bash scripts/restart.sh "$@"
