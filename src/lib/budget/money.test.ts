import { fc, it } from "@fast-check/vitest"
import { expect, test } from "vitest"

import { AMOUNT_MAX } from "@/lib/budget/items"
import { centsOf, formatMoney, formatSigned } from "@/lib/budget/money"

test("typed dollars become cents", () => {
  expect(centsOf(12.5)).toEqual({ ok: true, cents: 1250 })
  expect(centsOf(0.01)).toEqual({ ok: true, cents: 1 })
  expect(centsOf(19.99)).toEqual({ ok: true, cents: 1999 })
})

test("empty, zero and negative amounts are refused with a plain message", () => {
  expect(centsOf(null)).toEqual({ ok: false, message: "Enter an amount." })
  expect(centsOf(Number.NaN)).toEqual({
    ok: false,
    message: "Enter an amount.",
  })
  for (const typed of [0, -0, -5, 0.004, -0.01])
    expect(centsOf(typed)).toEqual({
      ok: false,
      message: "Enter an amount above $0.00.",
    })
})

test("an amount over the most one transaction holds is refused", () => {
  expect(centsOf(AMOUNT_MAX / 100)).toEqual({ ok: true, cents: AMOUNT_MAX })
  expect(centsOf(AMOUNT_MAX / 100 + 0.01)).toMatchObject({ ok: false })
  expect(centsOf(1e300)).toMatchObject({ ok: false })
  expect(centsOf(Infinity)).toMatchObject({ ok: false })
})

test("cents read as US dollars, income with a +", () => {
  expect(formatMoney(0)).toBe("$0.00")
  expect(formatMoney(5)).toBe("$0.05")
  expect(formatMoney(123_456)).toBe("$1,234.56")
  expect(formatSigned(2500, "out")).toBe("$25.00")
  expect(formatSigned(2500, "in")).toBe("+$25.00")
})

it.prop([fc.integer({ min: 1, max: AMOUNT_MAX })])(
  "the dollars a field shows for some cents come back as those cents",
  (cents) => {
    expect(centsOf(cents / 100)).toEqual({ ok: true, cents })
  }
)

it.prop([
  fc.oneof(
    fc.double({ min: -1e12, max: 0.0049, noNaN: true }),
    fc.integer({ min: -1_000_000, max: 0 }),
    fc.constantFrom(null, Number.NaN, -Infinity)
  ),
])("nothing at or under zero is ever accepted", (typed) => {
  expect(centsOf(typed).ok).toBe(false)
})

it.prop([fc.double({ min: 0.01, max: 1e9, noNaN: true })])(
  "an accepted amount is a whole number of cents, above zero and within the cap",
  (typed) => {
    const result = centsOf(typed)
    if (!result.ok) return
    expect(Number.isInteger(result.cents)).toBe(true)
    expect(result.cents).toBeGreaterThan(0)
    expect(result.cents).toBeLessThanOrEqual(AMOUNT_MAX)
  }
)

it.prop([fc.integer({ min: 0, max: AMOUNT_MAX })])(
  "formatted cents hold their dollars and cents digits",
  (cents) => {
    const digits = formatMoney(cents).replaceAll(/[^\d]/g, "")
    expect(Number(digits)).toBe(cents)
  }
)
