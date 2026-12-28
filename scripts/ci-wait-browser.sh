#!/usr/bin/env bash
# Waits for the Chromium download the setup action starts in the background (browser: true), and fails if it failed. Used by CI's unit job (Browser Mode) and e2e.
set -euo pipefail

waited=0
while [ ! -f "$RUNNER_TEMP/browser.done" ]; do
  if [ "$waited" -ge 600 ]; then
    echo "No browser download finished in about 2 minutes (did the job use setup with browser: true?)." >&2
    exit 1
  fi
  sleep 0.2
  waited=$((waited + 1))
done
if [ "$(cat "$RUNNER_TEMP/browser.done")" != 0 ]; then
  cat "$RUNNER_TEMP/browser.log"
  echo "The browser download failed." >&2
  exit 1
fi
