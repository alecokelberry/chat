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

export const CATEGORY_MAX = 40
export const NOTE_MAX = 200

/** The most one transaction holds, in cents: $999,999,999.99. */
export const AMOUNT_MAX = 99_999_999_999
