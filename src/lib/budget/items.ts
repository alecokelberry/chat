// What the Budget's page and its server share: a transaction's shape, kinds, starter categories and limits.
// Apart from transactions.ts so a page that only names a kind never loads Drizzle.

export const KINDS = ["out", "in"] as const
export type Kind = (typeof KINDS)[number]

export type Transaction = {
  id: string
  kind: Kind
  /** Integer cents, above 0. */
  amount: number
  category: string
  /** The owner's calendar day, `YYYY-MM-DD`. */
  day: string
  note: string | null
  createdAt: number
}

/** The categories offered before the owner has used any, per kind. */
export const STARTER_CATEGORIES: Record<Kind, readonly string[]> = {
  out: [
    "Groceries",
    "Dining",
    "Housing",
    "Bills",
    "Transport",
    "Shopping",
    "Health",
    "Fun",
    "Other",
  ],
  in: ["Paycheck", "Other"],
}

/** The picker's categories for a kind: the starters, then the owner's own in order, each name once whatever its case. */
export function categoriesFor(
  kind: Kind,
  own: readonly string[]
): readonly string[] {
  const seen = new Set(
    STARTER_CATEGORIES[kind].map((name) => name.toLowerCase())
  )
  const added = own
    .toSorted((a, b) => a.localeCompare(b))
    .filter((name) => {
      const key = name.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  return [...STARTER_CATEGORIES[kind], ...added]
}

export const CATEGORY_MAX = 40
export const NOTE_MAX = 200

/** The most one transaction holds, in cents: $999,999,999.99. */
export const AMOUNT_MAX = 99_999_999_999
