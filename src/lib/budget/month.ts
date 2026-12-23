// The Budget's calendar: months (`YYYY-MM`) and days (`YYYY-MM-DD`) are the owner's own, in the browser's time zone, so no time zone math is stored.
// Pure, safe in the browser and on the server.
import type { Transaction } from "@/lib/budget/items"

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

const pad = (value: number) => String(value).padStart(2, "0")

export const isMonth = (value: unknown): value is string =>
  typeof value === "string" && MONTH.test(value)

/** A real calendar day, `2026-02-30` refused. */
export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !DAY.test(value)) return false
  const [year = 0, month = 0, day = 0] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** The day `at` falls on in this time zone. */
export const dayOf = (at: number) => {
  const date = new Date(at)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const monthOfDay = (day: string) => day.slice(0, 7)

export const currentMonth = (now: number) => monthOfDay(dayOf(now))

/** The first and last possible day of a month, for a range on the day column. */
export const monthRange = (month: string) => ({
  from: `${month}-01`,
  to: `${month}-31`,
})

const calendar = (day: string) => {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number)
  return new Date(year, month - 1, date)
}

/** December 2026 */
export const monthLabel = (month: string) =>
  calendar(`${month}-01`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  })

const dayName = (day: string, today: string) => {
  if (day === today) return "Today"
  const before = calendar(today)
  before.setDate(before.getDate() - 1)
  if (day === dayOf(before.getTime())) return "Yesterday"
  return calendar(day).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  })
}

export type DayGroup = { day: string; label: string; items: Transaction[] }

/** A month's transactions by day, newest day first (Today, Yesterday, then dates), and newest first within a day. */
export function groupByCalendarDay(
  transactions: readonly Transaction[],
  today: string
): DayGroup[] {
  const sorted = transactions.toSorted(
    (a, b) =>
      b.day.localeCompare(a.day) ||
      b.createdAt - a.createdAt ||
      b.id.localeCompare(a.id)
  )
  return sorted.reduce<DayGroup[]>((groups, item) => {
    const last = groups.at(-1)
    if (last?.day === item.day) last.items.push(item)
    else
      groups.push({
        day: item.day,
        label: dayName(item.day, today),
        items: [item],
      })
    return groups
  }, [])
}

/**
 * A month's loaded transactions with what this tab changed since: `saved` holds each add and edit in order (the latest of a row wins, and a
 * row saved into this month shows before a load has it), `deleted` the ids hidden. A load that lands before a save does must not undo it,
 * and each row shows once.
 */
export function withChanges(
  loaded: readonly Transaction[],
  changes: { saved: readonly Transaction[]; deleted: readonly string[] },
  month: string
): Transaction[] {
  const latest = new Map(changes.saved.map((one) => [one.id, one]))
  const loadedIds = new Set(loaded.map((one) => one.id))
  return [
    ...loaded,
    ...[...latest.values()].filter((one) => !loadedIds.has(one.id)),
  ]
    .map((one) => latest.get(one.id) ?? one)
    .filter(
      (one) =>
        monthOfDay(one.day) === month && !changes.deleted.includes(one.id)
    )
}
