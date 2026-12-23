// The Budget as server functions, beside the chat list's (src/lib/chat/list.ts): each is checked with zod
// and limited to the signed-in user's own transactions.
import { env } from "cloudflare:workers"
import { createServerFn } from "@tanstack/react-start"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"

import { userId } from "@/lib/auth/user-id"
import { AMOUNT_MAX, CATEGORY_MAX, KINDS, NOTE_MAX } from "@/lib/budget/items"
import { isDay, isMonth } from "@/lib/budget/month"
import {
  addTransaction,
  deleteTransaction,
  listMonth,
  usedCategories,
  updateTransaction,
} from "@/lib/budget/transactions"

const DAY_MS = 86_400_000

const Month = z.object({ month: z.string().refine(isMonth) })

const Add = z.object({
  id: z.uuid(),
  kind: z.enum(KINDS),
  amount: z.number().int().min(1).max(AMOUNT_MAX),
  category: z.string().trim().min(1).max(CATEGORY_MAX),
  day: z.string().refine(isDay),
  note: z.string().trim().min(1).max(NOTE_MAX).nullable(),
  // The browser's clock, so a row sorts the same before and after a reload; it only orders a day.
  createdAt: z
    .number()
    .int()
    .min(0)
    .refine((at) => at <= Date.now() + DAY_MS),
})

const Delete = z.object({ id: z.uuid() })

export const getBudget = createServerFn({ method: "GET" })
  .validator(Month)
  .handler(async ({ data }) => {
    const user = await userId()
    return user === null ? [] : listMonth(drizzle(env.DB), user, data.month)
  })

export const getBudgetCategories = createServerFn({ method: "GET" }).handler(
  async () => {
    const user = await userId()
    return user === null
      ? { in: [], out: [] }
      : usedCategories(drizzle(env.DB), user)
  }
)

export const addBudgetTransaction = createServerFn({ method: "POST" })
  .validator(Add)
  .handler(async ({ data }) => {
    const user = await userId()
    if (user === null) throw new Error("Not signed in")
    await addTransaction(drizzle(env.DB), user, data)
  })

export const updateBudgetTransaction = createServerFn({ method: "POST" })
  .validator(Add)
  .handler(async ({ data }) => {
    const user = await userId()
    if (user === null) throw new Error("Not signed in")
    if (!(await updateTransaction(drizzle(env.DB), user, data)))
      throw new Error("No such transaction")
  })

export const deleteBudgetTransaction = createServerFn({ method: "POST" })
  .validator(Delete)
  .handler(async ({ data }) => {
    const user = await userId()
    if (user === null) throw new Error("Not signed in")
    await deleteTransaction(drizzle(env.DB), user, data.id)
  })
