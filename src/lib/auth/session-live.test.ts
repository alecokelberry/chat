import { describe, expect, it } from "vitest"

import { sessionLive } from "@/lib/auth/session-live"
import { testD1 } from "@/lib/chat/test-d1"

async function withSession(expiresAt: string) {
  const { d1: db } = testD1()
  await db
    .prepare(
      `insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt") values ('u', 'U', 'u@x.test', 0, '2026-01-01', '2026-01-01')`
    )
    .run()
  await db
    .prepare(
      `insert into "session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "userId") values ('s', ?, 't', '2026-01-01', '2026-01-01', 'u')`
    )
    .bind(expiresAt)
    .run()
  return db
}

describe("sessionLive", () => {
  const now = Date.parse("2026-06-01T00:00:00Z")

  it("is true before the session expires", async () => {
    const db = await withSession("2026-06-02T00:00:00.000Z")
    expect(await sessionLive(db, "s", now)).toBe(true)
  })
  it("is false once it has expired", async () => {
    const db = await withSession("2026-05-31T00:00:00.000Z")
    expect(await sessionLive(db, "s", now)).toBe(false)
  })
  it("is false when the session is gone (signed out or revoked)", async () => {
    const db = await withSession("2026-06-02T00:00:00.000Z")
    await db.prepare(`delete from "session"`).run()
    expect(await sessionLive(db, "s", now)).toBe(false)
  })
})
