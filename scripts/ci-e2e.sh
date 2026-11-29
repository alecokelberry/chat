#!/usr/bin/env bash
# CI's e2e: builds and makes the fresh local D1 side by side, waits for the
# browser the setup action started, then runs Playwright, which skips its own
# database step (E2E_DB_READY, playwright.config.ts). Locally, `pnpm e2e` is
# unchanged. Arguments go to `playwright test`.
set -euo pipefail

pnpm exec vite build --mode test &
build=$!
(
  rm -rf .wrangler/state
  pnpm exec wrangler d1 migrations apply chat --local
  pnpm exec wrangler d1 execute chat --local --file e2e/seed.sql
) &
database=$!
wait "$build"
wait "$database"

# Started in the background by .github/actions/setup.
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

echo "Build, database and browser ready after ${SECONDS} s; starting Playwright."
E2E_DB_READY=1 exec pnpm exec playwright test "$@"
