#!/usr/bin/env bash
# Wrapper to delegate status command to scripts/status.sh
exec bash scripts/status.sh "$@"
