import { fc, it } from "@fast-check/vitest"
import { expect, test } from "vitest"

import type { Transaction } from "@/lib/budget/items"
import {
  currentMonth,
  dayOf,
  groupByCalendarDay,
  isDay,
  isMonth,
  monthLabel,
  monthOfDay,
  monthRange,
  withSaved,
} from "@/lib/budget/month"

// Runs in America/New_York (vitest.config.ts), so DST days of 23 and 25 hours are in range.
const at = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour).getTime()

const spend = (id: string, day: string, createdAt: number): Transaction => ({
  id,
  kind: "out",
  amount: 100,
  category: "Other",
  day,
  note: null,
  createdAt,
})

test("months and days are only real calendar ones", () => {
  expect(isMonth("2026-12")).toBe(true)
  for (const bad of [
    "2026-13",
    "2026-00",
    "2026-1",
    "26-12",
    "2026-12-01",
    5,
    null,
  ])
    expect(isMonth(bad)).toBe(false)
  expect(isDay("2026-12-03")).toBe(true)
  expect(isDay("2028-02-29")).toBe(true)
  for (const bad of [
    "2026-02-29",
    "2026-02-30",
    "2026-04-31",
    "2026-12-00",
    "2026-12",
    "x",
  ])
    expect(isDay(bad)).toBe(false)
})

test("a month reads as its name", () => {
  expect(monthLabel("2026-12")).toBe("December 2026")
  expect(monthLabel("2027-01")).toBe("January 2027")
})

test("a day groups as Today, Yesterday, then its date", () => {
  const groups = groupByCalendarDay(
    [
      spend("a", "2026-12-01", 1),
      spend("b", "2026-12-03", 2),
      spend("c", "2026-12-02", 3),
    ],
    "2026-12-03"
  )
  expect(groups.map((group) => group.label)).toEqual([
    "Today",
    "Yesterday",
    "Tue, Dec 1",
  ])
})

test("yesterday is right across a month's start", () => {
  const [group] = groupByCalendarDay(
    [spend("a", "2026-11-30", 1)],
    "2026-12-01"
  )
  expect(group?.label).toBe("Yesterday")
})

test("within a day, the newest is first", () => {
  const [group] = groupByCalendarDay(
    [
      spend("a", "2026-12-03", 1),
      spend("b", "2026-12-03", 3),
      spend("c", "2026-12-03", 2),
    ],
    "2026-12-03"
  )
  expect(group?.items.map((item) => item.id)).toEqual(["b", "c", "a"])
})

const days = fc
  .integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2028, 0, 1) })
  .map(dayOf)

it.prop([
  fc.array(fc.tuple(days, fc.integer({ min: 0, max: 1000 })), {
    maxLength: 30,
  }),
  days,
])(
  "every transaction lands in exactly one group, newest day first",
  (rows, today) => {
    const items = rows.map(([day, createdAt], index) =>
      spend(String(index), day, createdAt)
    )
    const groups = groupByCalendarDay(items, today)
    expect(groups.flatMap((group) => group.items)).toHaveLength(items.length)
    const order = groups.map((group) => group.day)
    expect(order).toEqual(order.toSorted().toReversed())
    expect(new Set(order).size).toBe(order.length)
    for (const group of groups)
      for (const item of group.items) expect(item.day).toBe(group.day)
  }
)

it.prop([fc.integer({ min: Date.UTC(2024, 0, 1), max: Date.UTC(2028, 0, 1) })])(
  "a moment's day is a real day in its month, and in range",
  (moment) => {
    const day = dayOf(moment)
    expect(isDay(day)).toBe(true)
    expect(monthOfDay(day)).toBe(currentMonth(moment))
    const { from, to } = monthRange(currentMonth(moment))
    expect(day >= from && day <= to).toBe(true)
  }
)

test("a day is the owner's local one, not UTC's", () => {
  expect(dayOf(at(2026, 12, 31, 23))).toBe("2026-12-31")
  expect(currentMonth(at(2026, 12, 31, 23))).toBe("2026-12")
})

test("a saved row joins its month once, and an edited row shows in place", () => {
  const old = spend("old", "2026-12-01", 1)
  const mine = spend("mine", "2026-12-03", 5)
  const edited = { ...mine, amount: 999 }
  const added = withSaved([old], mine, "2026-12")
  expect(added.map((t) => t.id)).toEqual(["old", "mine"])
  expect(withSaved(added, edited, "2026-12")).toEqual([old, edited])
})

test("a row saved into another month doesn't show, and an edit that moves a row away takes it out", () => {
  const a = spend("a", "2026-12-01", 1)
  const b = spend("b", "2026-12-02", 2)
  expect(withSaved([a], spend("other", "2026-11-03", 2), "2026-12")).toEqual([
    a,
  ])
  expect(withSaved([a, b], { ...b, day: "2027-01-02" }, "2026-12")).toEqual([a])
  const moved = { ...a, day: "2026-12-05" }
  expect(withSaved([], moved, "2026-12")).toEqual([moved])
})

it.prop([fc.array(fc.nat({ max: 9 }), { maxLength: 10 }), fc.nat({ max: 9 })])(
  "every row shows once, and the saved one is the latest",
  (rows, saved) => {
    const all = [...new Set(rows)].map((n) => spend(`t${n}`, "2026-12-01", n))
    const mine = spend(`t${saved}`, "2026-12-01", 100)
    const shown = withSaved(all, mine, "2026-12")
    const ids = shown.map((one) => one.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(shown).toContainEqual(mine)
  }
)
