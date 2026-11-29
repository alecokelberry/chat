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

  // The whole rule, for every input: on exactly when the keyboard is up, or it
  // was on and the page is still panned (and not zoomed); then it sits at the pan.
  it.prop([
    fc.boolean(),
    fc.integer({ min: 0, max: 600 }),
    fc.integer({ min: 0, max: 900 }),
    fc.integer({ min: 0, max: 900 }),
    fc.constantFrom(1, 2),
  ])(
    "is on while the keyboard is up, or while a pan it followed is undone",
    (was, keyboard, offsetTop, scrollY, scale) => {
      const top = Math.max(offsetTop, scrollY)
      const fit = keyboardFit(was, {
        keyboard,
        offsetTop,
        scrollY,
        scale,
        height: 400,
      })
      expect(fit.on).toBe(keyboard > 0 || (was && scale === 1 && top > 0))
      expect(fit.top).toBe(top)
    }
  )
})
