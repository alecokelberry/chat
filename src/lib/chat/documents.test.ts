import { fc, it } from "@fast-check/vitest"
import type { UIMessage } from "ai"
import { expect, test } from "vitest"

import { attachmentOf, attachmentsOf } from "@/lib/chat/documents"
import { attachmentsOf as libraryRows } from "@/lib/chat/library"
import { wordsOf } from "@/lib/chat/message-index"
import { modelMessages } from "@/lib/ai/history"

type Part = UIMessage["parts"][number]

const INLINE = ["image/jpeg", "image/png", "image/webp", "image/gif"]

const filePart = (mediaType: string, url: string, filename?: string): Part => ({
  type: "file",
  mediaType,
  url,
  filename,
})

const textPart = (text: string): Part => ({ type: "text", text })

/** A document part whose data lacks most of a document's fields. */
const brokenDocument = (name: string): Part => {
  const part: { type: "data-document"; data: unknown } = {
    type: "data-document",
    data: { name },
  }
  return part
}

test("an inline JPEG, PNG, WebP or GIF is an image", () => {
  for (const type of INLINE)
    expect(
      attachmentOf(filePart(type, `data:${type};base64,AAAA`, "a.img"))
    ).toMatchObject({ kind: "image", name: "a.img", data: "AAAA" })
})

test("other files are not attachments", () => {
  for (const part of [
    filePart("image/jpeg", "https://example.com/a.jpg", "a.jpg"),
    filePart("image/svg+xml", "data:image/svg+xml;base64,AAAA", "a.svg"),
    filePart("image/jpeg", "data:image/png,not-base64"),
    filePart("application/pdf", "data:application/pdf;base64,AAAA"),
    textPart("hi"),
  ])
    expect(attachmentOf(part)).toBeNull()
})

test("a broken document is not an attachment", () => {
  expect(attachmentOf(brokenDocument("a"))).toBeNull()
})

/** A file name; control characters are the index's own markers. */
const name = fc.string().filter((text) => !/\p{Cc}/u.test(text))

const parts: fc.Arbitrary<Part> = fc.oneof(
  fc.record({
    type: fc.constant("file" as const),
    mediaType: fc.oneof(
      fc.constantFrom(...INLINE, "image/svg+xml", "image/heic", "text/html"),
      fc.string()
    ),
    url: fc.oneof(
      fc.constantFrom(...INLINE).map((t) => `data:${t};base64,AAAA`),
      fc.constantFrom(...INLINE).map((t) => `data:${t},raw`),
      fc.webUrl(),
      fc.string()
    ),
    filename: fc.option(name, { nil: undefined }),
  }),
  fc.record({
    type: fc.constant("data-document" as const),
    data: fc.record({
      name,
      mediaType: fc.constantFrom("application/pdf", "text/plain"),
      text: fc.string(),
      cut: fc.boolean(),
    }),
  }),
  name.map(brokenDocument),
  fc.string().map(textPart)
)

// Every reader agrees with the one rule: a part the rule rejects reaches
// neither the model, Search nor the Library.
it.prop([fc.array(parts, { maxLength: 8 })])(
  "every reader agrees on what is an attachment",
  async (all) => {
    const message: UIMessage = { id: "m", role: "user", parts: all }
    const kept = all.flatMap((part) => attachmentOf(part) ?? [])
    expect(attachmentsOf(message)).toEqual(kept)
    expect(libraryRows([message])).toHaveLength(kept.length)
    const words = wordsOf(message)
    for (const { name } of kept) expect(words).toContain(name.trim())
    const sent = await modelMessages([message], true)
    const files = sent.flatMap((m) =>
      typeof m.content === "string"
        ? []
        : m.content.filter((c) => c.type === "file")
    )
    expect(files).toHaveLength(kept.filter((a) => a.kind === "image").length)
  }
)

test("a document's extra fields can't make it an image", () => {
  const part: Part = {
    type: "data-document",
    data: {
      name: "a",
      mediaType: "text/html",
      text: "<b>",
      cut: false,
      kind: "image",
      data: "AAAA",
    },
  }
  expect(attachmentOf(part)).toEqual({
    kind: "document",
    name: "a",
    mediaType: "text/html",
    text: "<b>",
    cut: false,
  })
})
