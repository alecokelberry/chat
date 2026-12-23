import { beforeEach, expect, test, vi } from "vitest"

const read = vi.hoisted(() => vi.fn<() => Promise<unknown>>())

vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => ({ headers: new Headers() }),
}))
vi.mock("@/lib/auth/server", () => ({ readSession: read }))

const { signedIn } = await import("@/lib/auth/user-id")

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
