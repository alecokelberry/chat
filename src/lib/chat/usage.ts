// What each reply used, for Settings › Usage: a D1 row per finished or stopped reply, kept after its chat
// is deleted and summed per model in D1, never row by row in the Worker.
import { count, eq, sql, sum } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

export const replyUsage = sqliteTable(
  "reply_usage",
  {
    seq: integer().primaryKey(),
    userId: text().notNull(),
    model: text().notNull(),
    inputTokens: integer().notNull(),
    outputTokens: integer().notNull(),
    at: integer().notNull(),
  },
  (table) => [index("reply_usage_user_idx").on(table.userId, table.model)]
)

export type ModelUsage = { model: string; replies: number; tokens: number }

export async function recordUsage(
  d1: D1Database,
  row: {
    userId: string
    model: string
    inputTokens: number
    outputTokens: number
  }
) {
  await drizzle(d1)
    .insert(replyUsage)
    .values({ ...row, at: Date.now() })
}

export async function usageByModel(
  d1: D1Database,
  userId: string
): Promise<ModelUsage[]> {
  const rows = await drizzle(d1)
    .select({
      model: replyUsage.model,
      replies: count(),
      tokens: sum(
        sql`${replyUsage.inputTokens} + ${replyUsage.outputTokens}`
      ).mapWith(Number),
    })
    .from(replyUsage)
    .where(eq(replyUsage.userId, userId))
    .groupBy(replyUsage.model)
  return rows
}
