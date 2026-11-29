import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { keyboardFit } from "@/lib/keyboard-fit"

const rest = { keyboard: 0, offsetTop: 0, scrollY: 0, scale: 1, height: 714 }

describe("keyboardFit", () => {
  test("is off with no keyboard and nothing panned", () => {
    expect(keyboardFit(false, rest).on).toBe(false)
  })

  // #398: Safari's resize arrives with offsetTop 0 while scrollY is already 330.
  test("uses the page's scroll when the pan hasn't reached offsetTop yet", () => {
    expect(
      keyboardFit(false, { ...rest, keyboard: 330, height: 384, scrollY: 330 })
    ).toEqual({ on: true, top: 330, height: 384 })
  })

  test("uses offsetTop when it is the larger", () => {
    expect(
      keyboardFit(false, {
        ...rest,
        keyboard: 330,
        height: 384,
        offsetTop: 396,
      }).top
    ).toBe(396)
  })

  // #397: focusout drops the keyboard before the pan is undone; the header must
  // stay where the finger is until the page settles.
  test("stays on after the keyboard goes while the page is still panned", () => {
    expect(
      keyboardFit(true, { ...rest, height: 384, offsetTop: 330, scrollY: 330 })
        .on
    ).toBe(true)
  })

  test("turns off once the pan is undone", () => {
    expect(keyboardFit(true, rest).on).toBe(false)
  })

  test("a pinch-zoom pan doesn't turn it on", () => {
    expect(
      keyboardFit(false, { ...rest, scale: 2, offsetTop: 200, height: 357 }).on
    ).toBe(false)
  })

  it.prop([
    fc.boolean(),
    fc.integer({ min: 0, max: 600 }),
    fc.integer({ min: 0, max: 900 }),
    fc.integer({ min: 0, max: 900 }),
  ])(
    "never translates by less than the page was panned",
    (was, keyboard, offsetTop, scrollY) => {
      const fit = keyboardFit(was, {
        keyboard,
        offsetTop,
        scrollY,
        scale: 1,
        height: 400,
      })
      if (fit.on) expect(fit.top).toBe(Math.max(offsetTop, scrollY))
    }
  )
})
