#!/usr/bin/env bash
set -eu
[ "${CODESPACES:-}" = true ] || exit 0

ready() { curl -fsS --max-time 2 -o /dev/null http://127.0.0.1:4310/monitor/healthz 2>/dev/null; }
if ready; then exit 0; fi

setsid -f node .devcontainer/demo.mjs </dev/null >/tmp/money-tour-demo.log 2>&1
for attempt in {1..30}; do
  if ready; then exit 0; fi
  sleep 1
done
echo "Money Tour did not start. See /tmp/money-tour-demo.log in this workspace." >&2
exit 1
