import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { textDirection } from "./direction"

describe("textDirection", () => {
  test("follows the first letter", () => {
    expect(textDirection("Hello")).toBe("ltr")
    expect(textDirection("مرحبا")).toBe("rtl")
    expect(textDirection("שלום עולם")).toBe("rtl")
    expect(textDirection("123 — مرحبا")).toBe("rtl")
    expect(textDirection("Chat مرحبا")).toBe("ltr")
    expect(textDirection("")).toBe("ltr")
    expect(textDirection("12 34 …")).toBe("ltr")
  })

  it.prop([fc.string({ unit: fc.constantFrom("0", "1", " ", "-", "…", "!") })])(
    "is left to right when there is no letter",
    (text) => {
      expect(textDirection(text)).toBe("ltr")
    }
  )

  it.prop([
    fc.stringMatching(/^[0-9 !-]{0,8}$/),
    fc.stringMatching(/^[\u0627-\u063a\u0641-\u064a]{1,6}$/),
    fc.string(),
  ])(
    "is right to left when the first letter is Arabic",
    (lead, arabic, rest) => {
      expect(textDirection(`${lead}${arabic}${rest}`)).toBe("rtl")
    }
  )
})
