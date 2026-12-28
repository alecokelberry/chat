#!/usr/bin/env bash
# CI's e2e: builds and makes the fresh local D1 side by side, waits for the
# browser the setup action started, then runs Playwright, which skips its own
# database step (E2E_DB_READY, playwright.config.ts). Locally, `pnpm e2e` is
# unchanged. Arguments go to `playwright test`.
set -euo pipefail

pnpm exec vite build --mode test &
build=$!
pnpm db:e2e &
database=$!
wait "$build"
wait "$database"

# Started in the background by .github/actions/setup.
scripts/ci-wait-browser.sh

echo "Build, database and browser ready after ${SECONDS} s; starting Playwright."
E2E_DB_READY=1 exec pnpm exec playwright test "$@"
