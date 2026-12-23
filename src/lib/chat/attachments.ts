// Attachments: the files sent with a question, prepared in the browser (PDFs and text as text via
// documents.ts, images scaled to IMAGE_EDGE and re-encoded as JPEG data URLs). The Agents SDK stores
// a part's bytes apart from its message row and deletes them with the chat.
import type { FileUIPart, UIMessage } from "ai"

import { TEXT_LIMIT, type DocumentPart } from "@/lib/chat/documents"

export const MAX_FILES = 4
export const MAX_FILE_BYTES = 10_000_000
const IMAGE_EDGE = 1600

export const ACCEPT = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  ".heic",
  ".heif",
  "application/pdf",
  ".pdf",
  "text/*",
  ...[
    "md",
    "json",
    "csv",
    "tsv",
    "ts",
    "tsx",
    "js",
    "jsx",
    "mjs",
    "py",
    "rb",
    "go",
    "rs",
    "java",
    "kt",
    "swift",
    "c",
    "h",
    "cpp",
    "cs",
    "php",
    "sh",
    "yaml",
    "yml",
    "toml",
    "ini",
    "sql",
    "html",
    "css",
    "xml",
    "log",
    "txt",
  ].map((extension) => `.${extension}`),
]

export type AttachmentPart = FileUIPart | DocumentPart

const MAX_PAGES = 1_000

export const isImageFile = (file: File) =>
  file.type.startsWith("image/") || isHeic(file)
const isPdf = (file: File) =>
  file.type === "application/pdf" || /\.pdf$/i.test(file.name)

export function attachmentPart(file: File): Promise<AttachmentPart> {
  return isImageFile(file) ? imagePart(file) : documentPart(file)
}

async function documentPart(file: File): Promise<DocumentPart> {
  const text = (isPdf(file) ? await pdfText(file) : await file.text()).trim()
  if (text.includes("\u0000"))
    throw new AttachmentError(`${file.name}: Not a text file`)
  if (text === "") throw new NoTextError(`${file.name}: No text found`)
  return {
    type: "data-document",
    data: {
      name: file.name || "file",
      mediaType: isPdf(file) ? "application/pdf" : "text/plain",
      text: text.slice(0, TEXT_LIMIT),
      cut: text.length > TEXT_LIMIT,
    },
  }
}

async function pdfText(file: File): Promise<string> {
  if (import.meta.env.SSR) return ""
  const { extractText, getDocumentProxy } = await import("unpdf")
  try {
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()))
    if (pdf.numPages > MAX_PAGES)
      throw new AttachmentError(`${file.name}: Over ${MAX_PAGES} pages`)
    const { text } = await extractText(pdf, { mergePages: true })
    return text
  } catch (error) {
    if (error instanceof AttachmentError) throw error
    throw new AttachmentError(`Can't read ${file.name}`)
  }
}

export class AttachmentError extends Error {}

export class NoTextError extends AttachmentError {}

const isHeic = (file: File) =>
  /^image\/hei[cf]$/.test(file.type) || /\.hei[cf]$/i.test(file.name)

async function imagePart(file: File): Promise<FileUIPart> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new AttachmentError(
      isHeic(file)
        ? "Can't read HEIC in this browser"
        : `Can't read ${file.name || "this image"}`
    )
  })
  const scale = Math.min(1, IMAGE_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext("2d")
  // A transparent PNG goes on white, not JPEG's black.
  if (context) {
    context.fillStyle = "#fff"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  }
  bitmap.close()
  return {
    type: "file",
    mediaType: "image/jpeg",
    filename: file.name || "image.jpg",
    url: canvas.toDataURL("image/jpeg", 0.85),
  }
}

export const questionParts = (
  text: string,
  attachments: AttachmentPart[]
): UIMessage["parts"] => [
  ...attachments,
  ...(text === "" ? [] : [{ type: "text" as const, text }]),
]

// A new chat's first attachments wait here for its page to send: history state has size limits photos can pass.
const handedOff = new Map<string, AttachmentPart[]>()

export const handOffFiles = (chatId: string, files: AttachmentPart[]) =>
  handedOff.set(chatId, files)

export const handedOffFiles = (chatId: string): AttachmentPart[] =>
  handedOff.get(chatId) ?? []

export function takeHandedOffFiles(chatId: string): AttachmentPart[] {
  const files = handedOff.get(chatId) ?? []
  handedOff.delete(chatId)
  return files
}
