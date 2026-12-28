import type { UIMessage } from "ai"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  forget,
  isLoaded,
  loadMessages,
  loadFailed,
  refetch,
  remember,
} from "@/lib/chat/messages-cache"

const message = (id: string): UIMessage => ({
  id,
  role: "user",
  parts: [{ type: "text", text: id }],
})

const ID = "chat-one"

function serve(body: () => Response | Promise<Response>) {
  vi.stubGlobal("window", {})
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => body())
  )
}

beforeEach(() => forget(ID))
afterEach(() => vi.unstubAllGlobals())

describe("a failed load (#586)", () => {
  it("is remembered for the chat, not shown as an empty chat", async () => {
    serve(() => new Response("", { status: 500 }))
    expect(await loadMessages(ID)).toEqual([])
    expect(loadFailed(ID)).toBe(true)
  })

  it("clears once a refetch succeeds", async () => {
    serve(() => new Response("", { status: 500 }))
    await loadMessages(ID)
    serve(() => Response.json([message("a")]))
    expect(await refetch(ID)).toEqual([message("a")])
    expect(loadFailed(ID)).toBe(false)
  })

  it("stays failed when a refetch fails too", async () => {
    serve(() => new Response("", { status: 500 }))
    await loadMessages(ID)
    expect(await refetch(ID)).toBeNull()
    expect(loadFailed(ID)).toBe(true)
  })
})

describe("a refetch that lands late (#588)", () => {
  it("never caches an older copy over a newer one", async () => {
    serve(() => Response.json([message("old")]))
    remember(ID, [message("old"), message("new")])
    await refetch(ID)
    expect(isLoaded(ID)).toBe(true)
    expect(await loadMessages(ID)).toEqual([message("old"), message("new")])
  })
})
