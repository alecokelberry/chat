import { defineConfig, mergeConfig } from "vitest/config"

import base from "./vitest.unit.config"

// Vitest for Stryker (pnpm mutate). Stryker finds a test again by its name, and
// @fast-check/vitest puts a random seed in each property test's name, so every
// mutant run would match no test and the mutant would "survive". One fixed seed
// gives property tests the same names every run (and the same inputs, so a
// score doesn't move by luck).
export default mergeConfig(
  base,
  defineConfig({ test: { setupFiles: ["./vitest.stryker-seed.ts"] } })
)
