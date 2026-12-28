import { fc, it } from "@fast-check/vitest"
import type { UIMessage } from "ai"
import { expect, test } from "vitest"

import {
  attachmentOf,
  attachmentsOf,
  documentKind,
  documentPrompt,
  TEXT_LIMIT,
} from "@/lib/chat/documents"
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

const name = fc.string().filter((text) => !/\p{Cc}/u.test(text))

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

const isInlineImage = (part: Part) =>
  part.type === "file" &&
  INLINE.some((type) => part.url.startsWith(`data:${type};base64,`))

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

    expect(
      libraryRows([message]).map(({ name, kind }) => ({ name, kind }))
    ).toEqual(
      kept.map((a) => ({
        name: a.name,
        kind: a.kind === "image" ? "image" : documentKind(a),
      }))
    )

    const words = wordsOf(message)
    for (const { name } of kept) expect(words).toContain(name.trim())
    for (const part of all)
      if (
        part.type === "file" &&
        !isInlineImage(part) &&
        part.filename !== undefined
      )
        expect(words).not.toContain(part.filename)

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

const goodData = {
  name: "n.txt",
  mediaType: "text/plain",
  text: "hi",
  cut: false,
}
const documentWith = (data: unknown, type = "data-document"): Part =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- a part is browser data: the test hand-makes ones the type forbids
  ({ type, data }) as Part

test("a document is kept as exactly its four fields, whatever else its data carries", () => {
  const attachment = attachmentOf(
    documentWith({ ...goodData, extra: "no", cut: true })
  )
  const kept = { ...goodData, cut: true }
  expect(attachment).toEqual({
    kind: "document",
    ...kept,
    part: { type: "data-document", data: kept },
  })
})

it.prop([
  fc.constantFrom("name", "mediaType", "text", "cut"),
  fc.constantFrom("missing", "wrong type"),
  fc.oneof(
    fc.integer(),
    fc.constant(null),
    fc.boolean(),
    fc.array(fc.string())
  ),
])(
  "a document with any field missing or of the wrong type is not an attachment",
  (field, how, wrong) => {
    const data: Record<string, unknown> = { ...goodData }
    if (how === "missing") delete data[field]
    // A boolean is right for `cut` only: swap in a string there.
    else data[field] = field === "cut" ? "yes" : wrong
    expect(attachmentOf(documentWith(data))).toBeNull()
  }
)

it.prop([
  fc.oneof(
    fc.constant(null),
    fc.constant(undefined),
    fc.string(),
    fc.integer(),
    fc.array(fc.string())
  ),
])("a document whose data isn't an object is not an attachment", (data) => {
  expect(attachmentOf(documentWith(data))).toBeNull()
})

test("data shaped like a document under another part type is not an attachment", () => {
  expect(attachmentOf(documentWith(goodData, "data-other"))).toBeNull()
})

test("an image without a file name is called Image", () => {
  expect(
    attachmentOf(filePart("image/png", "data:image/png;base64,AAAA"))
  ).toMatchObject({ kind: "image", name: "Image" })
})

test("the model reads a document as its name and text, noting a cut", () => {
  expect(documentPrompt(goodData)).toBe('Attached file "n.txt":\n\nhi')
  expect(documentPrompt({ ...goodData, cut: true })).toBe(
    `Attached file "n.txt" (cut at ${TEXT_LIMIT.toLocaleString("en-US")} characters):\n\nhi`
  )
})

test("the model never reads more than the limit of a document's text", () => {
  const text = "a".repeat(TEXT_LIMIT) + "b"
  const prompt = documentPrompt({ ...goodData, text, cut: true })
  expect(prompt.endsWith("a")).toBe(true)
  expect(prompt).not.toContain("b")
})
