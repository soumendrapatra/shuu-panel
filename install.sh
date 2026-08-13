#!/usr/bin/env bash
# Wrapper to delegate installation to scripts/install.sh
exec bash scripts/install.sh "$@"
