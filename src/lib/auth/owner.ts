// Which account /setup adds a passkey to: the one named by OWNER_USER_ID (wrangler.jsonc, .dev.vars), never
// picked by order, email or name. A database with no such account yet (a fresh local one) gets it made with that id.
type Account = { id: string; email: string; name: string }

export type OwnerStore = {
  findUserById(id: string): Promise<Account | null>
  createUser(user: Account & { emailVerified: boolean }): Promise<Account>
}

export const OWNER = { email: "owner@chat.test", name: "Alec" }

export async function ownerAccount(
  ownerId: unknown,
  store: OwnerStore
): Promise<Account> {
  if (typeof ownerId !== "string" || ownerId === "") {
    throw new Error("OWNER_USER_ID isn't set.")
  }
  return (
    (await store.findUserById(ownerId)) ??
    store.createUser({ ...OWNER, id: ownerId, emailVerified: false })
  )
}
