import { fc, it } from "@fast-check/vitest"
import { wcagContrast } from "culori/fn"
import { describe, expect, test, vi } from "vitest"

import {
  accentColors,
  INK,
  PRESETS,
  saveAccent,
  savedAccent,
} from "@/lib/accent"

// Stand-ins for the browser's storage and <html>'s style: this runs in Node.
const storage = new Map<string, string>()
vi.stubGlobal("localStorage", {
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
})
const style = {
  setProperty: vi.fn<(name: string, value: string) => void>(),
  removeProperty: vi.fn<(name: string) => void>(),
}
vi.stubGlobal("document", { documentElement: { style } })

const HEX = /^#[0-9a-f]{6}$/

const anyHex = fc
  .tuple(
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 })
  )
  .map((rgb) => `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`)

describe("accentColors", () => {
  test("every preset keeps its own tuned pair, readable in both themes", () => {
    for (const preset of PRESETS) {
      expect(accentColors(preset.light)).toEqual({
        light: preset.light,
        dark: preset.dark,
      })
      expect(wcagContrast(preset.light, INK.light)).toBeGreaterThanOrEqual(3)
      expect(wcagContrast(preset.dark, INK.dark)).toBeGreaterThanOrEqual(3)
    }
  })

  it.prop([anyHex])(
    "any color comes out readable under the send button's ink, in both themes",
    (hex) => {
      const { light, dark } = accentColors(hex)
      expect(light).toMatch(HEX)
      expect(dark).toMatch(HEX)
      expect(wcagContrast(light, INK.light)).toBeGreaterThanOrEqual(3)
      expect(wcagContrast(dark, INK.dark)).toBeGreaterThanOrEqual(3)
    }
  )

  test("a color that's already readable is kept as it is", () => {
    expect(accentColors("#2563eb").light).toBe("#2563eb")
    expect(accentColors("#facc15").dark).toBe("#facc15")
  })

  test("something that isn't a color gives the default pink", () => {
    expect(accentColors("not a color")).toEqual({
      light: PRESETS[0].light,
      dark: PRESETS[0].dark,
    })
  })

  it.prop([anyHex])(
    "a color that doesn't read moves only as far as it needs to",
    (hex) => {
      const colors = accentColors(hex)
      for (const scheme of ["light", "dark"] as const) {
        // Already readable colors are kept (tested above); the rest land just past the 3:1 line.
        if (wcagContrast(hex, INK[scheme]) >= 3) continue
        const contrast = wcagContrast(colors[scheme], INK[scheme])
        expect(contrast).toBeGreaterThanOrEqual(3)
        expect(contrast).toBeLessThan(3.25)
      }
    }
  )

  test("a pale color deepens for light mode, a dark one lifts for dark mode", () => {
    expect(
      wcagContrast(accentColors("#fde68a").light, "#fde68a")
    ).toBeGreaterThan(1.5)
    expect(
      wcagContrast(accentColors("#1e3a8a").dark, "#1e3a8a")
    ).toBeGreaterThan(1.5)
  })
})

describe("savedAccent", () => {
  test("reads back what was saved", () => {
    const saved = { pick: "#2f7bf5", ...accentColors("#2f7bf5") }
    expect(savedAccent(JSON.stringify(saved))).toEqual(saved)
  })

  test("a pick saves in lowercase, and Pink however it's typed clears it", () => {
    saveAccent("#2F7BF5")
    expect(savedAccent(storage.get("accent") ?? null)?.pick).toBe("#2f7bf5")
    saveAccent("#EC4899")
    expect(storage.has("accent")).toBe(false)
  })

  test("a pick is applied to the page: both themes set, or both cleared for Pink", () => {
    style.setProperty.mockClear()
    style.removeProperty.mockClear()
    saveAccent("#2f7bf5")
    const colors = accentColors("#2f7bf5")
    expect(style.setProperty.mock.calls).toEqual([
      ["--accent-light", colors.light],
      ["--accent-dark", colors.dark],
    ])
    expect(style.removeProperty).not.toHaveBeenCalled()
    style.setProperty.mockClear()
    saveAccent("#ec4899")
    expect(style.setProperty).not.toHaveBeenCalled()
    expect(style.removeProperty.mock.calls).toEqual([
      ["--accent-light"],
      ["--accent-dark"],
    ])
  })

  test("anything else is no choice: the default pink", () => {
    for (const text of [
      null,
      "",
      "blue",
      "{",
      '{"pick":"#2f7bf5"}',
      '{"pick":"#2f7bf5","light":"red;}","dark":"#000000"}',
    ])
      expect(savedAccent(text)).toBeNull()
  })
})
