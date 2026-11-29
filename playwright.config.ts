import { defineConfig, devices } from "@playwright/test"

// e2e on a production build served by Wrangler's local runtime (workerd) on a fresh local D1, at localhost: passkeys need a host name.
// `pnpm e2e` builds with `--mode test` (adds ui-sdk's agent bridge); `pnpm smoke` runs @nvidia tests on the real Super (NVIDIA_API_KEY, AI_GATEWAY_URL, AI_GATEWAY_TOKEN).
// The build copies secrets into dist/server/.dev.vars, which preview would prefer over the environment, so it goes first.
const PORT = 3400
export const BASE_URL = `http://localhost:${PORT}`
export const E2E_SETUP_CODE = "e2e-setup-code"
const ci = (process.env.CI ?? "") !== ""
const smoke = process.env.NVIDIA_SMOKE === "1"
// CI (scripts/ci-e2e.sh) makes the database beside the build, so the server only has to start.
const dbReady = process.env.E2E_DB_READY === "1"

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: ci,
  fullyParallel: true,
  // A hosted runner has 4 CPUs; Playwright's default uses 2. 4 workers starved the server and the 12x-throttled test (long-chat), so 3. e2e/seed.sql seeds a Dev account per worker.
  workers: ci ? 3 : undefined,
  retries: ci ? 1 : 0,
  failOnFlakyTests: ci,
  reporter: ci ? [["github"], ["list"], ["blob"]] : "list",
  globalTimeout: ci ? 12 * 60_000 : 0,
  expect: { timeout: 10_000 },
  use: { baseURL: BASE_URL, trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  ...(smoke ? { grep: /@nvidia/ } : { grepInvert: /@nvidia/ }),
  webServer: {
    command: `${dbReady ? "rm -rf dist/server/.dev.vars" : "rm -rf .wrangler/state dist/server/.dev.vars && wrangler d1 migrations apply chat --local && wrangler d1 execute chat --local --file e2e/seed.sql"} && vite preview --host localhost --port ${PORT} --strictPort`,
    url: `${BASE_URL}/sign-in`,
    reuseExistingServer: false,
    env: {
      CLOUDFLARE_INCLUDE_PROCESS_ENV: "true",
      BETTER_AUTH_SECRET: "e2e-only-secret-at-least-32-characters",
      SETUP_CODE: E2E_SETUP_CODE,
      DEV_SIGN_IN: "1",
      OWNER_USER_ID: "e2e-owner",
      PASSKEY_RP_ID: "localhost",
      MOCK_MODEL: smoke ? "0" : "1",
      ...(smoke
        ? {}
        : {
            NVIDIA_API_KEY: "unused-by-the-mock",
            AI_GATEWAY_URL: "https://gateway.invalid",
            AI_GATEWAY_TOKEN: "unused-by-the-mock",
            KEENABLE_API_KEY: "unused-by-the-mock",
          }),
    },
  },
})
