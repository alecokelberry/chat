import { fc, it } from "@fast-check/vitest"
import type { UIMessage } from "ai"
import { expect, test } from "vitest"

import { attachmentOf, attachmentsOf, documentKind } from "@/lib/chat/documents"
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

/** Names of rejected file parts: made of a letter text parts never hold, so
 *  one in Search's words would mean a rejected file was indexed. */
const rejectedName = fc.stringMatching(/^[Ω]{3,8}$/u)

const accepted = fc.record({
  type: fc.constant("file" as const),
  mediaType: fc.string(),
  url: fc.constantFrom(...INLINE).map((type) => `data:${type};base64,AAAA`),
  filename: fc.option(name, { nil: undefined }),
})

const rejected = fc.record({
  type: fc.constant("file" as const),
  mediaType: fc.oneof(fc.constantFrom(...INLINE), fc.string()),
  url: fc.oneof(
    fc.constantFrom(...INLINE).map((type) => `data:${type},raw`),
    fc
      .constantFrom("image/svg+xml", "image/heic", "text/html")
      .map((type) => `data:${type};base64,AAAA`),
    fc.webUrl(),
    fc.string()
  ),
  filename: rejectedName,
})

const document = fc.record({
  type: fc.constant("data-document" as const),
  data: fc.record({
    name,
    mediaType: fc.constantFrom("application/pdf", "text/plain"),
    text: fc.string().filter((text) => !/Ω/u.test(text)),
    cut: fc.boolean(),
  }),
})

const parts: fc.Arbitrary<Part> = fc.oneof(
  accepted,
  rejected,
  document,
  rejectedName.map(brokenDocument),
  fc.string().map(textPart)
)

/** The rule, independently: a file part counts exactly when its URL is
 *  base64 data of a JPEG, PNG, WebP or GIF. */
const isInlineImage = (part: Part) =>
  part.type === "file" &&
  INLINE.some((type) => part.url.startsWith(`data:${type};base64,`))

// Every reader agrees with the one rule: a part the rule rejects reaches
// neither the model, Search nor the Library.
it.prop([fc.array(parts, { maxLength: 8 })])(
  "every reader agrees on what is an attachment",
  async (all) => {
    const message: UIMessage = { id: "m", role: "user", parts: all }
    const kept = attachmentsOf(message)
    const wellFormed = (part: Part) =>
      part.type === "data-document" &&
      typeof part.data === "object" &&
      part.data !== null &&
      "text" in part.data
    expect(kept).toHaveLength(
      all.filter((part) => isInlineImage(part) || wellFormed(part)).length
    )
    for (const part of all)
      if (part.type === "file")
        expect(attachmentOf(part) !== null).toBe(isInlineImage(part))

    // Library: one row per attachment, same name and kind.
    expect(
      libraryRows([message]).map(({ name, kind }) => ({ name, kind }))
    ).toEqual(
      kept.map((a) => ({
        name: a.name,
        kind: a.kind === "image" ? "image" : documentKind(a),
      }))
    )

    // Search: kept names match, rejected files' names don't.
    const words = wordsOf(message)
    for (const { name } of kept) expect(words).toContain(name.trim())
    for (const part of all)
      if (
        part.type === "file" &&
        !isInlineImage(part) &&
        part.filename !== undefined
      )
        expect(words).not.toContain(part.filename)

    // Model: images go whole to one that sees them, as "[image: name]"
    // to one that doesn't, and nothing else file-like goes.
    const images = kept.filter((a) => a.kind === "image")
    const sees = await modelMessages([message], true)
    expect(fileParts(sees)).toHaveLength(images.length)
    const blind = await modelMessages([message], false)
    expect(fileParts(blind)).toHaveLength(0)
    const text = JSON.stringify(blind)
    for (const { name } of images)
      expect(text).toContain(JSON.stringify(`[image: ${name}]`).slice(1, -1))
  }
)

const fileParts = (messages: Awaited<ReturnType<typeof modelMessages>>) =>
  messages.flatMap((message) =>
    typeof message.content === "string"
      ? []
      : message.content.filter((part) => part.type === "file")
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
  expect(attachmentOf(part)).toMatchObject({
    kind: "document",
    name: "a",
    mediaType: "text/html",
    text: "<b>",
    cut: false,
  })
})

test("the model gets the media type the URL says", () => {
  expect(
    attachmentOf(filePart("text/html", "data:image/png;base64,AAAA", "a.png"))
  ).toMatchObject({ part: { mediaType: "image/png" } })
})
