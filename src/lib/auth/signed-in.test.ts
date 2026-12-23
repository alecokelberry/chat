import { readFileSync } from "node:fs"

import { beforeEach, expect, test, vi } from "vitest"

const read = vi.hoisted(() => vi.fn<() => Promise<unknown>>())

vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => ({ headers: new Headers() }),
}))
vi.mock("@/lib/auth/server", () => ({ readSession: read }))

const { signedIn } = await import("@/lib/auth/signed-in")

// The middleware as Start runs it before a handler; `next` stands for the handler.
const run = (next: () => unknown) =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- only `next` is read, so the rest of Start's options are left out
  signedIn.options.server?.({ next } as never)

beforeEach(() => read.mockReset())

test("a signed-out call is refused and its handler never runs", async () => {
  read.mockResolvedValue(null)
  const next = vi.fn<() => unknown>()
  await expect(run(next)).rejects.toMatchObject({ options: { to: "/sign-in" } })
  expect(next).not.toHaveBeenCalled()
})

test("a signed-in call reaches the handler with the user's id", async () => {
  read.mockResolvedValue({ user: { id: "u" } })
  const next = vi.fn<() => unknown>()
  await run(next)
  expect(next).toHaveBeenCalledWith({ context: { userId: "u" } })
})

// Nothing runs a whole server function in Node (Start's request context is missing), so this checks that each
// one names the guard, apart from the few that answer a signed-out caller on purpose.
const ANSWERS_SIGNED_OUT = [
  "getApp",
  "getSession",
  "getSignIn",
  "getCustomizeNow",
]

test.each([
  "src/lib/chat/list.ts",
  "src/lib/budget/functions.ts",
  "src/lib/auth/session.ts",
])(
  "every server function in %s has the guard or is listed as answering signed out",
  (file) => {
    const source = readFileSync(file, "utf8")
    const found = [
      ...source.matchAll(
        /export const (\w+) = createServerFn[\s\S]*?\.handler\(/g
      ),
    ]
    expect(found.length).toBeGreaterThan(0)
    for (const [chain, name] of found)
      expect(
        chain.includes(".middleware([signedIn])") ||
          ANSWERS_SIGNED_OUT.includes(name ?? ""),
        `${name} needs .middleware([signedIn])`
      ).toBe(true)
  }
)
