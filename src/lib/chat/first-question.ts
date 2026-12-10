// A new chat's first question, shown from the moment of Send until the chat holds its own copy: the chat's socket can
// take a second to open, and the question is sent only then (src/components/chat/chat.tsx). It is sent with the id it
// was shown with, so the thread swaps nothing when the real one arrives.
import type { ChatStatus, UIMessage } from "ai"

import { questionParts, type AttachmentPart } from "@/lib/chat/attachments"

/** The question as it will be sent, or nothing when nothing will be (its files were lost and it had no words). */
export function firstQuestion(
  id: string,
  first: { text: string; files?: number } | undefined,
  files: AttachmentPart[]
): UIMessage | undefined {
  if (first === undefined) return undefined
  const lost = files.length < (first.files ?? 0)
  if (lost && first.text === "") return undefined
  return { id, role: "user", parts: questionParts(first.text, files) }
}

/** What the thread shows: the waiting question until the chat has any message of its own, or fails. */
export function shownThread(
  question: UIMessage | undefined,
  messages: UIMessage[],
  status: ChatStatus
): { unsent: boolean; thread: UIMessage[] } {
  const unsent =
    question !== undefined && messages.length === 0 && status !== "error"
  return { unsent, thread: unsent ? [question] : messages }
}
