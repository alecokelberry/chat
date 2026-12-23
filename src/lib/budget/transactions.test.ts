import { drizzle } from "drizzle-orm/sqlite-proxy"
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core"
import { beforeEach, expect, test } from "vitest"

import type { Transaction } from "@/lib/budget/items"
import {
  addTransaction,
  deleteTransaction,
  listMonth,
  updateTransaction,
  usedCategories,
} from "@/lib/budget/transactions"
import { testD1 } from "@/lib/chat/test-d1"

// Runs against a real SQLite (D1 is SQLite) with the app's migrations, via test-d1.ts.
let sqlite: ReturnType<typeof testD1>["sqlite"]
let db: BaseSQLiteDatabase<"async", unknown>

beforeEach(() => {
  const made = testD1()
  sqlite = made.sqlite
  sqlite.exec("pragma foreign_keys = on")
  for (const id of ["u", "other"])
    sqlite.exec(
      `insert into user (id, name, email, emailVerified, createdAt, updatedAt) values ('${id}', 'U', '${id}@x', 0, 0, 0)`
    )
  db = drizzle(async (sql, params, method) => {
    const statement = sqlite.prepare(sql)
    // A null param (a missing note) must stay in place, which isInput alone would drop.
    const values = params.filter(
      (param) => param === null || made.isInput(param)
    )
    if (method === "run") {
      statement.run(...values)
      return { rows: [] }
    }
    return {
      rows: statement.all(...values).map((row) => Object.values(row)),
    }
  })
})

const row = (id: string, fields: Partial<Transaction> = {}): Transaction => ({
  id,
  kind: "out",
  amount: 1250,
  category: "Groceries",
  day: "2026-12-03",
  note: null,
  createdAt: 1,
  ...fields,
})

test("a month holds only that month's transactions, newest day first, then newest first", async () => {
  await addTransaction(db, "u", row("a", { day: "2026-12-01" }))
  await addTransaction(db, "u", row("b", { day: "2026-12-31", createdAt: 1 }))
  await addTransaction(db, "u", row("c", { day: "2026-12-31", createdAt: 2 }))
  await addTransaction(db, "u", row("d", { day: "2026-11-30" }))
  await addTransaction(db, "u", row("e", { day: "2027-01-01" }))
  const december = await listMonth(db, "u", "2026-12")
  expect(december.map((item) => item.id)).toEqual(["c", "b", "a"])
  expect((await listMonth(db, "u", "2026-11")).map((item) => item.id)).toEqual([
    "d",
  ])
  expect(await listMonth(db, "u", "2026-10")).toEqual([])
})

test("a saved transaction reads back as it was given", async () => {
  const income = row("i", {
    kind: "in",
    amount: 250_000,
    category: "Paycheck",
    note: "Dec 1",
  })
  await addTransaction(db, "u", income)
  expect(await listMonth(db, "u", "2026-12")).toEqual([income])
})

test("every read is scoped to the user", async () => {
  await addTransaction(db, "u", row("mine"))
  await addTransaction(db, "other", row("theirs"))
  expect((await listMonth(db, "u", "2026-12")).map((item) => item.id)).toEqual([
    "mine",
  ])
  expect(
    (await listMonth(db, "other", "2026-12")).map((item) => item.id)
  ).toEqual(["theirs"])
  expect(await listMonth(db, "nobody", "2026-12")).toEqual([])
})

test("saving the same id again leaves the first save alone", async () => {
  await addTransaction(db, "u", row("a", { amount: 100 }))
  await addTransaction(db, "u", row("a", { amount: 999 }))
  expect(await listMonth(db, "u", "2026-12")).toMatchObject([{ amount: 100 }])
})

test("one user can't take over another's transaction by its id", async () => {
  await addTransaction(db, "u", row("a", { amount: 100 }))
  await addTransaction(db, "other", row("a", { amount: 999 }))
  expect(await listMonth(db, "u", "2026-12")).toMatchObject([{ amount: 100 }])
  expect(await listMonth(db, "other", "2026-12")).toEqual([])
})

test("the table refuses a zero amount and an unknown kind", () => {
  const insert = (kind: string, amount: number) =>
    sqlite.exec(
      `insert into "transaction" (id, userId, kind, amount, category, day, createdAt) values ('x', 'u', '${kind}', ${amount}, 'c', '2026-12-03', 1)`
    )
  expect(() => insert("out", 0)).toThrow(/constraint/i)
  expect(() => insert("out", -5)).toThrow(/constraint/i)
  expect(() => insert("sideways", 5)).toThrow(/constraint/i)
  expect(() => insert("in", 5)).not.toThrow()
})

test("deleting a user deletes their transactions", async () => {
  await addTransaction(db, "u", row("a"))
  await addTransaction(db, "other", row("b"))
  sqlite.exec("delete from user where id = 'u'")
  expect(await listMonth(db, "u", "2026-12")).toEqual([])
  expect(await listMonth(db, "other", "2026-12")).toHaveLength(1)
})

test("an edit changes the fields and keeps the id and createdAt", async () => {
  await addTransaction(db, "u", row("a", { createdAt: 7 }))
  const edited = row("a", {
    kind: "in",
    amount: 999,
    category: "Paycheck",
    day: "2027-01-05",
    note: "Bonus",
    createdAt: 123,
  })
  expect(await updateTransaction(db, "u", edited)).toBe(true)
  expect(await listMonth(db, "u", "2026-12")).toEqual([])
  expect(await listMonth(db, "u", "2027-01")).toEqual([
    { ...edited, createdAt: 7 },
  ])
})

test("an edit can clear the note, and repeating it changes nothing more", async () => {
  await addTransaction(db, "u", row("a", { note: "Milk" }))
  await updateTransaction(db, "u", row("a", { note: null }))
  await updateTransaction(db, "u", row("a", { note: null }))
  expect(await listMonth(db, "u", "2026-12")).toMatchObject([{ note: null }])
})

test("one user can't edit or delete another's transaction", async () => {
  await addTransaction(db, "u", row("a", { amount: 100 }))
  expect(await updateTransaction(db, "other", row("a", { amount: 1 }))).toBe(
    false
  )
  expect(await deleteTransaction(db, "other", "a")).toBe(false)
  expect(await listMonth(db, "u", "2026-12")).toMatchObject([{ amount: 100 }])
})

test("editing a transaction that is gone changes nothing", async () => {
  expect(await updateTransaction(db, "u", row("missing"))).toBe(false)
  expect(await listMonth(db, "u", "2026-12")).toEqual([])
})

test("a delete removes the row, and a second delete is harmless", async () => {
  await addTransaction(db, "u", row("a"))
  await addTransaction(db, "u", row("b"))
  expect(await deleteTransaction(db, "u", "a")).toBe(true)
  expect(await deleteTransaction(db, "u", "a")).toBe(false)
  expect((await listMonth(db, "u", "2026-12")).map((item) => item.id)).toEqual([
    "b",
  ])
})

test("used categories are each kind's distinct names, for that user only, from any month", async () => {
  await addTransaction(
    db,
    "u",
    row("a", { category: "Pets", day: "2026-01-05" })
  )
  await addTransaction(
    db,
    "u",
    row("b", { category: "Pets", day: "2026-12-05" })
  )
  await addTransaction(db, "u", row("c", { kind: "in", category: "Gifts" }))
  await addTransaction(db, "other", row("d", { category: "Secret" }))
  const used = await usedCategories(db, "u")
  expect(used.out).toEqual(["Pets"])
  expect(used.in).toEqual(["Gifts"])
})

test("a user with no transactions has no used categories", async () => {
  expect(await usedCategories(db, "u")).toEqual({ in: [], out: [] })
})
