import { defineConfig } from "vitest/config"

// A time zone with daylight saving, so date logic meets 23- and 25-hour days.
process.env.TZ = "America/New_York"

// Unit tests: Vitest in Node for pure logic, apart from vite.config.ts so no app plugins load.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    name: "unit",
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
})
