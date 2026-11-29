import { fc, it } from "@fast-check/vitest"
import { expect } from "vitest"

import { answeredBy, thoughtFor } from "@/lib/chat/reply-metadata"

/** Durations from nothing to several hours, with the second's edges
 *  (999 ms and 1,000 ms) and the point where tenths stop (9.95 s) often. */
const duration = fc.oneof(
  fc.integer({ min: 1, max: 6 * 3_600_000 }),
  fc.integer({ min: 1, max: 10_000 }),
  fc.constantFrom(1, 49, 50, 999, 1000, 1001, 9949, 9950, 9999, 10_000)
)

/** The seconds a footer shows, or "<1s". */
const shown = (ms: number) =>
  answeredBy({ model: "ultra", ms })?.replace("Ultra · ", "")

it.prop([duration])("a footer never reads 0.0s or 0s", (ms) => {
  expect(shown(ms)).not.toMatch(/^0(\.0)?s$/)
})

it.prop([fc.integer({ min: 1, max: 999 })])(
  "a reply under a second reads <1s",
  (ms) => {
    expect(shown(ms)).toBe("<1s")
  }
)

it.prop([duration.filter((ms) => ms >= 1000)])(
  "a longer reply shows its time to the rounding it prints",
  (ms) => {
    const match = /^(\d+(?:\.\d)?)s$/.exec(shown(ms) ?? "")
    expect(match).not.toBeNull()
    // Tenths of a second below 10 s (9.95 s rounds up to "10s"), whole
    // seconds from there.
    expect(match?.[1]?.includes(".")).toBe(ms < 9950)
    // Within the rounding it prints: half a tenth, or half a second more
    // the tenth it was first rounded to.
    const printed = Number(match?.[1]) * 1000
    expect(Math.abs(printed - ms)).toBeLessThanOrEqual(ms < 9950 ? 50 : 550)
  }
)

it.prop([fc.integer({ min: 0, max: 6 * 3_600_000 })])(
  "Thought for never reads 0s",
  (ms) => {
    expect(thoughtFor({ thought: ms })).toMatch(/^Thought for [1-9]\d*s$/)
  }
)
