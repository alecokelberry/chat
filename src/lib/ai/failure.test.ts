import { APICallError } from "ai"
import { afterEach, expect, test, vi } from "vitest"

import { logReplyFailure, logTitleFailure } from "@/lib/ai/failure"

afterEach(() => vi.restoreAllMocks())

const where = { model: "nemotron", agent: "chat-1" }
const secret = "my private question"
const rejected = new APICallError({
  message: "Too many requests",
  url: "https://gateway.example/v1",
  requestBodyValues: { messages: [{ content: secret }] },
  statusCode: 429,
})

test("a failed reply logs one object with where, status and the Error", () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {})
  logReplyFailure(rejected, where)
  expect(spy).toHaveBeenCalledTimes(1)
  expect(spy).toHaveBeenCalledWith({
    event: "reply_failed",
    ...where,
    status: 429,
    error: rejected,
  })
})

test("a failed title warns with the same fields, and no status for a plain Error", () => {
  const spy = vi.spyOn(console, "warn").mockImplementation(() => {})
  const timeout = new Error("timed out")
  logTitleFailure(timeout, where)
  expect(spy).toHaveBeenCalledWith({
    event: "title_failed",
    ...where,
    status: undefined,
    error: timeout,
  })
})

test("no logged field other than the Error carries message text", () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {})
  logReplyFailure(rejected, where)
  const [logged] = spy.mock.calls[0] ?? []
  expect(Object.keys(logged)).toEqual([
    "event",
    "model",
    "agent",
    "status",
    "error",
  ])
  expect(JSON.stringify({ ...logged, error: undefined })).not.toContain(secret)
})
