#!/usr/bin/env bash
# Pull-the-plug demo: start a shift, kill it mid-job, restart, watch it resume.
set -u
cd "$(dirname "$0")/.."
rm -f runs/state.json
echo "== Shift 1: starting (will be killed mid-job) =="
NIGHTSHIFT_TICK_MS=1500 NIGHTSHIFT_MAX_CYCLES=1 node src/index.mjs &
PID=$!
sleep 4
kill -TERM "$PID"
wait "$PID" 2>/dev/null
echo
echo "== Shift 2: restarting — finished work must be skipped =="
NIGHTSHIFT_TICK_MS=300 NIGHTSHIFT_MAX_CYCLES=1 node src/index.mjs
echo
echo "== Morning report =="
cat runs/morning-report.md
