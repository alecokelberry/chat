// The one fast-check seed vitest.stryker.config.ts loads, so Stryker finds property tests by name.
import { fc } from "@fast-check/vitest"

fc.configureGlobal({ seed: 20261129 })
