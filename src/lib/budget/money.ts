// Money is integer cents end to end: typed dollars become cents here, and cents become US dollars for display.
import { AMOUNT_MAX, type Kind } from "@/lib/budget/items"

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})

/** Cents as US dollars: `$1,234.50`. */
export const formatMoney = (cents: number) => dollars.format(cents / 100)

/** An amount as a row shows it: income marked with a +. */
export const formatSigned = (cents: number, kind: Kind) =>
  kind === "in" ? `+${formatMoney(cents)}` : formatMoney(cents)

export type Amount =
  | { ok: true; cents: number }
  | { ok: false; message: string }

/** Typed dollars (a Number Input's value, null when empty) as cents, or the plain message for a refusal. */
export function centsOf(typed: number | null): Amount {
  if (typed === null || Number.isNaN(typed))
    return { ok: false, message: "Enter an amount." }
  const cents = Math.round(typed * 100)
  if (cents <= 0) return { ok: false, message: "Enter an amount above $0.00." }
  if (cents > AMOUNT_MAX)
    return {
      ok: false,
      message: `Enter an amount up to ${formatMoney(AMOUNT_MAX)}.`,
    }
  return { ok: true, cents }
}
