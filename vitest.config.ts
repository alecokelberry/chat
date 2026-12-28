// `pnpm test` runs both: unit (Node, pure logic) and browser (one component in Chromium). Stryker runs only the unit one (vitest.stryker.config.ts).
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    projects: ["vitest.unit.config.ts", "vitest.browser.config.ts"],
  },
})
