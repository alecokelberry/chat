// A month's numbers from its transactions, pure and safe in the browser and on the server (no Drizzle): the In, Out and Left over totals,
// Where it went (spending categories ranked biggest first, with each one's share of the month's spending), and the day groups of the list,
// optionally filtered to one spending category. Month stepping lives here too.
import type { Transaction } from "@/lib/budget/items"
import { groupByCalendarDay, type DayGroup } from "@/lib/budget/month"

export type Spending = { category: string; amount: number; share: number }

export type Summary = {
  /** Cents that came in. */
  income: number
  /** Cents that went out. */
  spent: number
  /** In minus Out: negative when more went out than came in. */
  leftOver: number
  /** Out transactions by category, biggest first (ties by name), income left out. */
  breakdown: Spending[]
  /** The list: `category`'s spending only when one is chosen, else everything, by day. */
  groups: DayGroup[]
}

export function summarize(
  transactions: readonly Transaction[],
  options: { category: string | null; today: string }
): Summary {
  const totals = new Map<string, number>()
  let income = 0
  let spent = 0
  for (const { kind, amount, category } of transactions) {
    if (kind === "in") income += amount
    else {
      spent += amount
      totals.set(category, (totals.get(category) ?? 0) + amount)
    }
  }
  const breakdown = [...totals]
    .map(([category, amount]) => ({ category, amount, share: amount / spent }))
    .toSorted(
      (a, b) => b.amount - a.amount || a.category.localeCompare(b.category)
    )
  const { category, today } = options
  const shown =
    category === null
      ? transactions
      : transactions.filter(
          (one) => one.kind === "out" && one.category === category
        )
  return {
    income,
    spent,
    leftOver: income - spent,
    breakdown,
    groups: groupByCalendarDay(shown, today),
  }
}

/** The month `by` months from `month` (`YYYY-MM`), across year ends. */
export function stepMonth(month: string, by: number): string {
  const [year = 0, number = 1] = month.split("-").map(Number)
  const at = year * 12 + (number - 1) + by
  return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`
}

/** A share as the page shows it: a whole percent, "<1%" for a sliver. */
export function formatShare(share: number): string {
  const percent = Math.round(share * 100)
  return percent === 0 && share > 0 ? "<1%" : `${percent}%`
}
