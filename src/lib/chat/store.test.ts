import { beforeEach, expect, test } from "vitest"

import { deleteChatRow, hasChat, removeChat, touchChat } from "@/lib/chat/store"
import { testD1 } from "@/lib/chat/test-d1"

// The wipe a delete schedules (src/lib/chat/agent.ts) skips a chat whose row is back, so a chat that
// comes back under its id keeps its messages. This is the row half of that guard.
let d1: D1Database
const owner = { userId: "u", id: "c" }

beforeEach(() => {
  const test = testD1()
  d1 = test.d1
  test.sqlite.exec(
    "insert into user (id, name, email, emailVerified, createdAt, updatedAt) values ('u', 'U', 'u@x', 0, 0, 0)"
  )
  test.sqlite.exec(
    "insert into chat (userId, id, createdAt, updatedAt) values ('u', 'c', 1000, 1000)"
  )
})

test("a deleted chat has no row, and a send under the same id brings it back", async () => {
  expect(await hasChat(d1, owner)).toBe(true)
  expect(await deleteChatRow(d1, owner)).toBe(true)
  expect(await hasChat(d1, owner)).toBe(false)

  await touchChat(d1, owner)
  expect(await hasChat(d1, owner)).toBe(true)
})

test("a delete whose agent wipe fails keeps the row, so deleting again works", async () => {
  await expect(
    removeChat(d1, owner, async () => {
      throw new Error("unavailable")
    })
  ).rejects.toThrow("unavailable")
  expect(await hasChat(d1, owner)).toBe(true)

  await removeChat(d1, owner, async () => undefined)
  expect(await hasChat(d1, owner)).toBe(false)
  await expect(removeChat(d1, owner, async () => undefined)).rejects.toThrow(
    "No such chat"
  )
})
