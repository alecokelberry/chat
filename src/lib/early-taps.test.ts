import { describe, expect, it } from "vitest"

import { MAX_AGE_MS, settleTaps } from "./early-taps"

const live = { connected: true, hydrated: true, disabled: false }

describe("settleTaps", () => {
  it("clicks a hydrated, enabled control once", () => {
    const { click, keep } = settleTaps([{ el: "a", at: 0 }], 100, () => live)
    expect(click).toEqual(["a"])
    expect(keep).toEqual([])
  })

  it("keeps a control React hasn't hydrated yet", () => {
    const tap = { el: "a", at: 0 }
    const { click, keep } = settleTaps([tap], 100, () => ({
      ...live,
      hydrated: false,
    }))
    expect(click).toEqual([])
    expect(keep).toEqual([tap])
  })

  it("drops a removed, expired or disabled control without clicking", () => {
    const states = {
      gone: { ...live, connected: false },
      off: { ...live, disabled: true },
      old: live,
    }
    const taps = [
      { el: "gone" as const, at: 0 },
      { el: "off" as const, at: 0 },
      { el: "old" as const, at: -MAX_AGE_MS },
    ]
    const { click, keep } = settleTaps(taps, 0, (el) => states[el])
    expect(click).toEqual([])
    expect(keep).toEqual([])
  })
})
