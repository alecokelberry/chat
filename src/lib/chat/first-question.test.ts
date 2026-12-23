import { fc, it } from "@fast-check/vitest"
import type { ChatStatus, UIMessage } from "ai"
import { describe, expect, test } from "vitest"

import {
  handedOff,
  handOff,
  shownThread,
  takeHandedOff,
} from "@/lib/chat/first-question"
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

describe("handOff", () => {
  test("holds the whole question until it is taken", () => {
    handOff("c1", "Hi", [image], "super")
    const first = handedOff("c1")
    expect(first?.model).toBe("super")
    expect(first?.message.role).toBe("user")
    expect(first?.message.parts).toEqual([image, { type: "text", text: "Hi" }])
    expect(handedOff("c1")).toBe(first)
    takeHandedOff("c1")
    expect(handedOff("c1")).toBeUndefined()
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
