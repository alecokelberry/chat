import { fc, it } from "@fast-check/vitest"
import { expect, test } from "vitest"

import type { Kind, Transaction } from "@/lib/budget/items"
import { formatShare, stepMonth, summarize } from "@/lib/budget/summary"

const row = (
  id: string,
  kind: Kind,
  amount: number,
  category = "Other",
  day = "2026-12-03"
): Transaction => ({
  id,
  kind,
  amount,
  category,
  day,
  note: null,
  createdAt: 1,
})

const today = "2026-12-03"
const all = { category: null, today }

test("In, Out and Left over add up, and Left over goes negative", () => {
  const month = [
    row("a", "in", 200_000, "Paycheck"),
    row("b", "out", 12_50),
    row("c", "out", 30_00),
  ]
  expect(summarize(month, all)).toMatchObject({
    income: 200_000,
    spent: 4250,
    leftOver: 195_750,
  })
  expect(summarize([row("d", "out", 500)], all).leftOver).toBe(-500)
  expect(summarize([], all)).toMatchObject({
    income: 0,
    spent: 0,
    leftOver: 0,
    breakdown: [],
    groups: [],
  })
})

test("Where it went ranks spending biggest first and leaves income out", () => {
  const month = [
    row("a", "out", 100, "Dining"),
    row("b", "out", 300, "Groceries"),
    row("c", "out", 100, "Bills"),
    row("d", "out", 50, "Groceries"),
    row("e", "in", 9999, "Paycheck"),
    row("f", "in", 1, "Other"),
  ]
  const { breakdown } = summarize(month, all)
  expect(breakdown.map((one) => [one.category, one.amount])).toEqual([
    ["Groceries", 350],
    ["Bills", 100],
    ["Dining", 100],
  ])
  expect(breakdown[0]?.share).toBeCloseTo(350 / 550)
})

test("a filter keeps only that spending category", () => {
  const month = [
    row("a", "out", 100, "Dining"),
    row("b", "out", 300, "Groceries"),
    row("c", "in", 5, "Groceries"),
  ]
  const { groups } = summarize(month, { category: "Groceries", today })
  expect(groups.flatMap((group) => group.items.map((one) => one.id))).toEqual([
    "b",
  ])
  expect(summarize(month, { category: "Nothing", today }).groups).toEqual([])
})

test("months step across year ends", () => {
  expect(stepMonth("2026-12", 1)).toBe("2027-01")
  expect(stepMonth("2027-01", -1)).toBe("2026-12")
  expect(stepMonth("2026-06", 0)).toBe("2026-06")
  expect(stepMonth("2026-03", -15)).toBe("2024-12")
})

test("a share reads as a whole percent, a sliver as under 1%", () => {
  expect(formatShare(1)).toBe("100%")
  expect(formatShare(0.426)).toBe("43%")
  expect(formatShare(0.001)).toBe("<1%")
  expect(formatShare(0)).toBe("0%")
})

const amount = fc.integer({ min: 1, max: 100_000_000 })
const transactions = fc
  .array(
    fc.record({
      kind: fc.constantFrom<Kind>("in", "out"),
      amount,
      category: fc.constantFrom(
        "Groceries",
        "Dining",
        "Other",
        "Paycheck",
        "x"
      ),
      day: fc.constantFrom("2026-12-01", "2026-12-02", "2026-12-03"),
    }),
    { maxLength: 40 }
  )
  .map((rows) =>
    rows.map((one, i) =>
      row(String(i), one.kind, one.amount, one.category, one.day)
    )
  )

it.prop([transactions])("In minus Out is Left over", (month) => {
  const { income, spent, leftOver } = summarize(month, all)
  expect(income - spent).toBe(leftOver)
})

it.prop([transactions])(
  "shares add to 100% within rounding when there is spending, and the breakdown sums to Out",
  (month) => {
    const { breakdown, spent } = summarize(month, all)
    expect(breakdown.reduce((sum, one) => sum + one.amount, 0)).toBe(spent)
    if (spent === 0) expect(breakdown).toEqual([])
    else
      expect(breakdown.reduce((sum, one) => sum + one.share, 0)).toBeCloseTo(
        1,
        9
      )
  }
)

it.prop([transactions])(
  "the breakdown is ranked by amount and never holds income-only categories",
  (month) => {
    const { breakdown } = summarize(month, all)
    const amounts = breakdown.map((one) => one.amount)
    expect(amounts).toEqual(amounts.toSorted((a, b) => b - a))
    const spending = new Set(
      month.filter((one) => one.kind === "out").map((one) => one.category)
    )
    for (const { category } of breakdown)
      expect(spending.has(category)).toBe(true)
  }
)

it.prop([
  transactions,
  fc.constantFrom("Groceries", "Dining", "Other", "Paycheck"),
])(
  "a filter keeps only that category's spending, and groups run newest day first",
  (month, category) => {
    const { groups } = summarize(month, { category, today })
    const kept = groups.flatMap((group) => group.items)
    expect(
      kept.every((one) => one.kind === "out" && one.category === category)
    ).toBe(true)
    expect(kept).toHaveLength(
      month.filter((one) => one.kind === "out" && one.category === category)
        .length
    )
    const days = groups.map((group) => group.day)
    expect(days).toEqual(days.toSorted().toReversed())
  }
)

it.prop([
  fc.integer({ min: 1990, max: 2100 }),
  fc.integer({ min: 1, max: 12 }),
  fc.integer({ min: -600, max: 600 }),
])(
  "stepping by n and back lands on the same month, always a real one",
  (year, month, by) => {
    const start = `${year}-${String(month).padStart(2, "0")}`
    const there = stepMonth(start, by)
    expect(there).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
    expect(stepMonth(there, -by)).toBe(start)
    expect(stepMonth(start, 1) > start).toBe(true)
  }
)
