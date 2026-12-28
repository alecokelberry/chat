import { expect, test } from "vitest"

import { testD1 } from "@/lib/chat/test-d1"

// The double must behave like D1 where the code leans on it: a batch is all or nothing.
test("a batch that fails leaves none of its statements applied", async () => {
  const { sqlite, d1 } = testD1()
  sqlite.exec(
    "insert into user (id, name, email, emailVerified, createdAt, updatedAt) values ('u', 'U', 'u@x', 0, 0, 0)"
  )
  const insert = (id: string) =>
    d1
      .prepare(
        "insert into chat (userId, id, createdAt, updatedAt) values ('u', ?1, 1, 1)"
      )
      .bind(id)
  await expect(
    d1.batch([insert("a"), insert("b"), insert("a")])
  ).rejects.toThrow(/UNIQUE|constraint/i)
  expect(sqlite.prepare("select count(*) as n from chat").get()).toEqual({
    n: 0,
  })
  await d1.batch([insert("a"), insert("b")])
  expect(sqlite.prepare("select count(*) as n from chat").get()).toEqual({
    n: 2,
  })
})
