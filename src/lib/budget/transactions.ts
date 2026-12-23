// The Budget's table in D1 through Drizzle (what the browser needs of it is in src/lib/budget/items.ts, which
// imports no Drizzle): a `transaction` row is one amount in or out, in integer cents, with a category, the
// owner's calendar day and an optional note. A month is one indexed read on (userId, day); nothing is
// totalled on the server. Every query is scoped to a user, and a user's rows go with the user.
// The table is the schema: `pnpm db:generate` writes its migrations into migrations/.
import { and, desc, eq, gte, lte, sql } from "drizzle-orm"
import {
  type BaseSQLiteDatabase,
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core"

import { KINDS, type Kind, type Transaction } from "@/lib/budget/items"
import { monthRange } from "@/lib/budget/month"

// Better Auth's user table (migrations/0001_auth.sql); not exported, so drizzle-kit leaves it alone.
const user = sqliteTable("user", { id: text().primaryKey() })

export const transaction = sqliteTable(
  "transaction",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text({ enum: KINDS }).notNull(),
    /** Integer cents, above 0. */
    amount: integer().notNull(),
    category: text().notNull(),
    /** The owner's calendar day, `YYYY-MM-DD`. */
    day: text().notNull(),
    note: text(),
    /** Epoch ms: orders transactions within a day. */
    createdAt: integer().notNull(),
  },
  (table) => [
    index("transaction_userId_day_idx").on(table.userId, table.day),
    check("transaction_kind_check", sql`${table.kind} in ('in', 'out')`),
    check("transaction_amount_check", sql`${table.amount} > 0`),
  ]
)

/** One user's transactions dated in `month` (`YYYY-MM`), newest day first, then newest first. */
export async function listMonth<Result>(
  db: BaseSQLiteDatabase<"async", Result>,
  userId: string,
  month: string
): Promise<Transaction[]> {
  const { from, to } = monthRange(month)
  return db
    .select({
      id: transaction.id,
      kind: transaction.kind,
      amount: transaction.amount,
      category: transaction.category,
      day: transaction.day,
      note: transaction.note,
      createdAt: transaction.createdAt,
    })
    .from(transaction)
    .where(
      and(
        eq(transaction.userId, userId),
        gte(transaction.day, from),
        lte(transaction.day, to)
      )
    )
    .orderBy(desc(transaction.day), desc(transaction.createdAt))
}

/** Every category `userId` has used, per kind, each once (the picker adds them after the starters). */
export async function usedCategories<Result>(
  db: BaseSQLiteDatabase<"async", Result>,
  userId: string
): Promise<Record<Kind, string[]>> {
  const rows = await db
    .selectDistinct({ kind: transaction.kind, category: transaction.category })
    .from(transaction)
    .where(eq(transaction.userId, userId))
  const used: Record<Kind, string[]> = { in: [], out: [] }
  for (const { kind, category } of rows) used[kind].push(category)
  return used
}

/** Saves `row` for `userId`. A row whose id exists already (a retry of the same save) is left as it is. */
export async function addTransaction<Result>(
  db: BaseSQLiteDatabase<"async", Result>,
  userId: string,
  row: Transaction
): Promise<void> {
  await db
    .insert(transaction)
    .values({ ...row, userId })
    .onConflictDoNothing()
}

/** Changes `row`'s fields (not its id or createdAt) when it is `userId`'s own. False when there is no such row to change. */
export async function updateTransaction<Result>(
  db: BaseSQLiteDatabase<"async", Result>,
  userId: string,
  row: Transaction
): Promise<boolean> {
  const changed = await db
    .update(transaction)
    .set({
      kind: row.kind,
      amount: row.amount,
      category: row.category,
      day: row.day,
      note: row.note,
    })
    .where(and(eq(transaction.id, row.id), eq(transaction.userId, userId)))
    .returning({ id: transaction.id })
  return changed.length > 0
}

/** Deletes `userId`'s transaction `id`. False when there was none, so a repeat is harmless. */
export async function deleteTransaction<Result>(
  db: BaseSQLiteDatabase<"async", Result>,
  userId: string,
  id: string
): Promise<boolean> {
  const gone = await db
    .delete(transaction)
    .where(and(eq(transaction.id, id), eq(transaction.userId, userId)))
    .returning({ id: transaction.id })
  return gone.length > 0
}
