import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { OWNER, ownerAccount, type OwnerStore } from "@/lib/auth/owner"

function storeOf(users: { id: string; email: string; name: string }[]) {
  const made: unknown[] = []
  const store: OwnerStore = {
    findUserById: async (id) => users.find((user) => user.id === id) ?? null,
    createUser: async (user) => {
      made.push(user)
      return user
    },
  }
  return { store, made }
}

const user = fc.record({
  id: fc.string({ minLength: 1 }),
  email: fc.string(),
  name: fc.string(),
})

describe("ownerAccount", () => {
  it.prop([fc.string({ minLength: 1 }), fc.array(user), fc.array(user)])(
    "is the account with the set id, whoever else exists",
    async (ownerId, before, after) => {
      const owner = { id: ownerId, email: "mine@x.test", name: "Me" }
      const others = [...before, ...after].filter(({ id }) => id !== ownerId)
      const { store, made } = storeOf([owner, ...others])
      expect(await ownerAccount(ownerId, store)).toEqual(owner)
      expect(made).toEqual([])
    }
  )

  it.prop([fc.string({ minLength: 1 }), fc.array(user)])(
    "makes the owner with that id when it is missing, and no other",
    async (ownerId, others) => {
      const { store, made } = storeOf(others.filter(({ id }) => id !== ownerId))
      const expected = { ...OWNER, id: ownerId, emailVerified: false }
      expect(await ownerAccount(ownerId, store)).toEqual(expected)
      expect(made).toEqual([expected])
    }
  )

  test.each([undefined, "", 7, null])("refuses %j", async (ownerId) => {
    await expect(ownerAccount(ownerId, storeOf([]).store)).rejects.toThrow(
      "OWNER_USER_ID"
    )
  })
})
