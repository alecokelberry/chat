import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { isStaleChunkError, mayReload, RELOAD_WINDOW_MS } from "./stale-code"

function store(initial?: string) {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set("stale-code-reload", initial)
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

// Wide enough to reach both sides of the window, not just near 0.
const time = fc.integer({ min: 1, max: 4 * RELOAD_WINDOW_MS })

describe("mayReload", () => {
  test("allows the first reload and blocks a second within the window", () => {
    const s = store()
    expect(mayReload(s, 1_000)).toBe(true)
    expect(mayReload(s, 1_000 + RELOAD_WINDOW_MS - 1)).toBe(false)
    expect(mayReload(s, 1_000 + RELOAD_WINDOW_MS)).toBe(true)
  })

  it.prop([time, time])(
    "never allows two reloads closer than the window",
    (a, b) => {
      const s = store()
      const first = mayReload(s, a)
      const second = mayReload(s, b)
      expect(first).toBe(true)
      expect(second).toBe(b - a >= RELOAD_WINDOW_MS)
    }
  )

  test("does not reload without working storage", () => {
    expect(mayReload(undefined, 5)).toBe(false)
    const broken = {
      getItem: () => {
        throw new Error("blocked")
      },
      setItem: () => {},
    }
    expect(mayReload(broken, 5)).toBe(false)
  })

  test("treats a junk stored value as no earlier reload", () => {
    expect(mayReload(store("nope"), 5)).toBe(true)
  })
})

describe("isStaleChunkError", () => {
  test.each([
    "Failed to fetch dynamically imported module: https://x/assets/a-1.js",
    "error loading dynamically imported module",
    "Importing a module script failed.",
    "Unable to preload CSS for /assets/a.css",
  ])("matches %s", (message) => {
    expect(isStaleChunkError(new Error(message))).toBe(true)
  })

  test("ignores other errors and non-errors", () => {
    expect(isStaleChunkError(new Error("boom"))).toBe(false)
    expect(
      isStaleChunkError("Failed to fetch dynamically imported module")
    ).toBe(false)
  })
})
