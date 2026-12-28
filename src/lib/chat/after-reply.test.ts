import { expect, test, vi } from "vitest"

import { afterReply, questionTitle, upToReply } from "@/lib/chat/after-reply"

test("the turn is indexed even when saving the time or naming fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  const index = vi.fn<() => Promise<void>>(async () => undefined)
  const fail = async () => {
    throw new Error("D1 unavailable")
  }
  await afterReply({ saveTime: fail, name: fail, index })
  expect(index).toHaveBeenCalledOnce()
})

test("naming waits for the saved time, and indexing for naming", async () => {
  const order: string[] = []
  await afterReply({
    saveTime: async () => void order.push("time"),
    name: async () => void order.push("name"),
    index: async () => void order.push("index"),
  })
  expect(order).toEqual(["time", "name", "index"])
})

test("a reply's turn ends at the reply, not at a later question", () => {
  const messages = ["q1", "r1", "q2"].map((id) => ({ id }))
  expect(upToReply(messages, "r1").map((m) => m.id)).toEqual(["q1", "r1"])
  expect(upToReply(messages, "gone")).toHaveLength(3)
})

test("a question's title is its first line, cut at a word", () => {
  expect(questionTitle("\n  Why is   the sky blue?\nmore")).toBe(
    "Why is the sky blue?"
  )
  expect(questionTitle("   ")).toBeNull()
  const long = questionTitle(`${"word ".repeat(30)}`)
  expect(long?.endsWith("…")).toBe(true)
  expect(long?.length).toBeLessThanOrEqual(61)
})
