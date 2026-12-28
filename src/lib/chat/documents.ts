// What a question holds besides its words: its attachments, each an image
// or a document, by one rule (attachmentOf) that every reader uses: the
// thread, the model's history, Search's words, the Library's rows and the
// Library's file address. A part comes from the browser, so a hand-made
// one can arrive; a part that isn't an attachment is simply not one, for
// all of them.
//
// An image is a file part whose URL is inline base64 data of a JPEG, PNG,
// WebP or GIF (the browser always sends JPEG, src/lib/chat/attachments.ts).
// Any other file part, such as a link the AI SDK would fetch from the
// server, is not an attachment.
//
// A document is a PDF or text file sent as its text. The browser reads the
// text, and the question carries it as a `data-document` part, so any model
// can answer about it, whether or not it sees images, and the thread can
// show the file's name. The model gets each one as a text part
// (documentPrompt), cut at TEXT_LIMIT characters with a note saying so.
// Shared by the browser and the server, so it imports no code.
import type { FileUIPart, UIMessage } from "ai"

/** The most of a document's text a question carries. */
export const TEXT_LIMIT = 100_000

export type DocumentData = {
  name: string
  mediaType: string
  text: string
  /** The text was longer than TEXT_LIMIT and was cut there. */
  cut: boolean
}

export type DocumentPart = { type: "data-document"; data: DocumentData }

export const isDocument = (
  part: UIMessage["parts"][number]
): part is DocumentPart =>
  part.type === "data-document" && isDocumentData(part.data)

/** Whether a part's data has a document's shape: a part comes from the
 *  browser, and a missing name would break its chip and its prompt. By
 *  hand, since zod would add 20 KB to the page. */
const isDocumentData = (data: unknown): data is DocumentData =>
  typeof data === "object" &&
  data !== null &&
  "name" in data &&
  typeof data.name === "string" &&
  "mediaType" in data &&
  typeof data.mediaType === "string" &&
  "text" in data &&
  typeof data.text === "string" &&
  "cut" in data &&
  typeof data.cut === "boolean"

/** A document as the text the model reads. */
export function documentPrompt({ name, text, cut }: DocumentData) {
  const note = cut
    ? ` (cut at ${TEXT_LIMIT.toLocaleString("en-US")} characters)`
    : ""
  return `Attached file "${name}"${note}:\n\n${text.slice(0, TEXT_LIMIT)}`
}

/** An image a question carries. `data` is its base64 bytes, `part` the
 *  part itself, for the model, with `mediaType` as the URL says. */
export type ImageAttachment = {
  kind: "image"
  name: string
  mediaType: string
  data: string
  part: FileUIPart
}

type DocumentAttachment = {
  kind: "document"
  /** The part itself, as the question carries it. */
  part: DocumentPart
} & DocumentData

/** A document's kind: a PDF, or else text. */
export const documentKind = ({ mediaType }: Pick<DocumentData, "mediaType">) =>
  mediaType === "application/pdf" ? "pdf" : "text"

export type Attachment = ImageAttachment | DocumentAttachment

/** An inline image's type and bytes: the only images a question keeps. */
const IMAGE_URL = /^data:(image\/(?:jpeg|png|webp|gif));base64,/

/** A part as an attachment, or null when it isn't one. */
export function attachmentOf(
  part: UIMessage["parts"][number]
): Attachment | null {
  if (part.type === "file") {
    const match = IMAGE_URL.exec(part.url)
    if (match === null) return null
    // Stryker disable next-line StringLiteral: group 1 always matched when the regex did; the fallback is for the type checker
    const mediaType = match[1] ?? ""
    return {
      kind: "image",
      name: part.filename ?? "Image",
      mediaType,
      data: part.url.slice(match[0].length),
      part: { ...part, mediaType },
    }
  }
  if (!isDocument(part)) return null
  // Built from the checked fields: a hand-made part's data may carry others.
  const { name, mediaType, text, cut } = part.data
  return {
    kind: "document",
    name,
    mediaType,
    text,
    cut,
    part: { type: "data-document", data: { name, mediaType, text, cut } },
  }
}

/** A message's attachments, in the order they were attached. */
export const attachmentsOf = (message: UIMessage): Attachment[] =>
  message.parts.flatMap((part) => attachmentOf(part) ?? [])
