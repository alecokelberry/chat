import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { ownerAccount, type OwnerStore } from "@/lib/auth/owner"

const placeholder = { email: "owner@chat.test", name: "Alec" }

function storeOf(users: { id: string; email: string; name: string }[]) {
  const made: string[] = []
  const store: OwnerStore = {
    findUserById: async (id) => users.find((user) => user.id === id) ?? null,
    createUser: async (user) => {
      made.push(user.id)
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
    "is the account with the set id, whatever else exists and in any order",
    async (ownerId, before, after) => {
      const owner = { id: ownerId, email: "mine@x.test", name: "Me" }
      const others = [...before, ...after].filter(({ id }) => id !== ownerId)
      const { store, made } = storeOf([
        ...before.filter(({ id }) => id !== ownerId),
        owner,
        ...others,
      ])
      expect(await ownerAccount(ownerId, store, placeholder)).toEqual(owner)
      expect(made).toEqual([])
    }
  )

  it.prop([fc.string({ minLength: 1 }), fc.array(user)])(
    "makes the account with that id when it is missing, and no other",
    async (ownerId, others) => {
      const { store, made } = storeOf(others.filter(({ id }) => id !== ownerId))
      const owner = await ownerAccount(ownerId, store, placeholder)
      expect(owner.id).toBe(ownerId)
      expect(made).toEqual([ownerId])
    }
  )

  test.each([undefined, "", 7, null])("refuses %j", async (ownerId) => {
    await expect(
      ownerAccount(ownerId, storeOf([]).store, placeholder)
    ).rejects.toThrow("OWNER_USER_ID")
  })
})
