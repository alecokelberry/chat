// The Budget as server functions, beside the chat list's (src/lib/chat/list.ts): each is checked with zod
// and limited to the signed-in user's own transactions.
import { env } from "cloudflare:workers"
import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { signedIn } from "@/lib/auth/signed-in"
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
  .middleware([signedIn])
  .validator(Month)
  .handler(({ data, context }) => listMonth(env.DB, context.userId, data.month))

export const getBudgetCategories = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .handler(({ context }) => usedCategories(env.DB, context.userId))

export const addBudgetTransaction = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Add)
  .handler(async ({ data, context }) => {
    await addTransaction(env.DB, context.userId, data)
  })

export const updateBudgetTransaction = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Add)
  .handler(async ({ data, context }) => {
    if (!(await updateTransaction(env.DB, context.userId, data)))
      throw new Error("No such transaction")
  })

export const deleteBudgetTransaction = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Delete)
  .handler(async ({ data, context }) => {
    await deleteTransaction(env.DB, context.userId, data.id)
  })
