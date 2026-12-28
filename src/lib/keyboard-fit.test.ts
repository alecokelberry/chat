import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { keyboardFit, keyboardRoom } from "@/lib/keyboard-fit"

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

describe("keyboardRoom", () => {
  const portrait = { innerWidth: 390, innerHeight: 714, offsetTop: 0 }

  test("is what the keyboard covers", () => {
    expect(keyboardRoom({ ...portrait, height: 384, typing: true })).toBe(330)
  })

  test("is nothing with no keyboard", () => {
    expect(keyboardRoom({ ...portrait, height: 714, typing: true })).toBe(0)
  })

  // #647: turning back to portrait left a visual viewport 340 tall with the keyboard down (no field focused), and Files drew in the top half.
  test("is nothing when no field has focus", () => {
    expect(keyboardRoom({ ...portrait, height: 384, typing: false })).toBe(0)
    expect(
      keyboardRoom({
        innerWidth: 402,
        innerHeight: 812,
        offsetTop: 0,
        height: 340,
        typing: false,
      })
    ).toBe(0)
  })

  // #545: back in portrait with no keyboard up, iOS reported 240 (Safari) and 92 (the app, panned 62).
  test("ignores a visual viewport too short for any keyboard", () => {
    expect(keyboardRoom({ ...portrait, height: 240, typing: true })).toBe(0)
    expect(
      keyboardRoom({
        innerWidth: 375,
        innerHeight: 548,
        offsetTop: 0,
        height: 243,
        typing: true,
      })
    ).toBe(305)
    expect(
      keyboardRoom({
        innerWidth: 390,
        innerHeight: 812,
        offsetTop: 62,
        height: 92,
        typing: true,
      })
    ).toBe(0)
  })

  // #545: in landscape the inset (324) was taller than the window (292).
  test("ignores a keyboard taller than the window", () => {
    expect(
      keyboardRoom({
        innerWidth: 844,
        innerHeight: 292,
        offsetTop: 0,
        height: -32,
        typing: true,
      })
    ).toBe(0)
  })

  it.prop([
    fc.integer({ min: 200, max: 2000 }),
    fc.integer({ min: 200, max: 2000 }),
    fc.integer({ min: 0, max: 1000 }),
    fc.integer({ min: -500, max: 3000 }),
  ])(
    "stays within the window",
    (innerWidth, innerHeight, offsetTop, height) => {
      const room = keyboardRoom({
        innerWidth,
        innerHeight,
        offsetTop,
        height,
        typing: true,
      })
      expect(room).toBeGreaterThanOrEqual(0)
      expect(room).toBeLessThanOrEqual(innerHeight)
    }
  )
})
