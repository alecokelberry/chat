import { afterEach, expect, test, vi } from "vitest"

import { fetchFile, type LibraryItem } from "@/lib/chat/library-items"

const item: LibraryItem = {
  chatId: "c",
  messageId: "m",
  part: 0,
  seq: 1,
  name: "a.png",
  kind: "image",
  size: 3,
  at: 0,
}

afterEach(() => vi.unstubAllGlobals())

test("an error response is not taken for the file", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("Not found", { status: 404 }))
  )
  await expect(fetchFile(item)).rejects.toThrow("404")
})

test("a good response gives its bytes", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("png"))
  )
  expect(await (await fetchFile(item)).text()).toBe("png")
})
