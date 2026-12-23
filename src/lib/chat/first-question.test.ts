import { fc, it } from "@fast-check/vitest"
import type { ChatStatus, UIMessage } from "ai"
import { describe, expect, test } from "vitest"

import { firstQuestion, shownThread } from "@/lib/chat/first-question"
import type { AttachmentPart } from "@/lib/chat/attachments"

const image: AttachmentPart = {
  type: "file",
  mediaType: "image/jpeg",
  filename: "a.jpg",
  url: "data:image/jpeg;base64,",
}

const status = fc.constantFrom<ChatStatus>(
  "ready",
  "submitted",
  "streaming",
  "error"
)
const message = fc.record({
  id: fc.string(),
  role: fc.constantFrom<UIMessage["role"]>("user", "assistant"),
  parts: fc.constant<UIMessage["parts"]>([]),
})

describe("firstQuestion", () => {
  test("is the words and handed-off files, under the id it will be sent with", () => {
    expect(firstQuestion("q1", { text: "Hi", files: 1 }, [image])).toEqual({
      id: "q1",
      role: "user",
      parts: [image, { type: "text", text: "Hi" }],
    })
  })

  test("is nothing without a first message", () => {
    expect(firstQuestion("q1", undefined, [])).toBeUndefined()
  })

  test("is nothing when its files were lost and it had no words, since nothing is sent", () => {
    expect(firstQuestion("q1", { text: "", files: 2 }, [image])).toBeUndefined()
  })

  test("keeps the words when only the files were lost", () => {
    expect(firstQuestion("q1", { text: "Hi", files: 1 }, [])?.parts).toEqual([
      { type: "text", text: "Hi" },
    ])
  })
})

describe("shownThread", () => {
  const question: UIMessage = { id: "q1", role: "user", parts: [] }

  it.prop([fc.array(message, { minLength: 1 }), status])(
    "shows the chat's own messages once it has any, so the question never shows twice",
    (messages, now) => {
      expect(shownThread(question, messages, now)).toEqual({
        unsent: false,
        thread: messages,
      })
    }
  )

  it.prop([status.filter((now) => now !== "error")])(
    "shows the waiting question while the chat has none",
    (now) => {
      expect(shownThread(question, [], now)).toEqual({
        unsent: true,
        thread: [question],
      })
    }
  )

  test("lets an error show instead of a question that never went", () => {
    expect(shownThread(question, [], "error").unsent).toBe(false)
  })

  it.prop([fc.array(message), status])(
    "is the chat's messages when there's no first question",
    (messages, now) => {
      expect(shownThread(undefined, messages, now).thread).toBe(messages)
    }
  )
})
