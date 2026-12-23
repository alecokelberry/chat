// A new chat's first question, handed over whole in memory (words, model and files) from the new-chat page to the
// chat screen, which sends it once its socket is up. Memory, not history state, since photos pass its size limits;
// a reload in between loses it. It is shown from the moment of Send until the chat holds its own copy.
import { generateId, type ChatStatus, type UIMessage } from "ai"

import type { ModelKey } from "@/lib/ai/models"
import { questionParts, type AttachmentPart } from "@/lib/chat/attachments"

type FirstQuestion = { message: UIMessage; model: ModelKey }

const handed = new Map<string, FirstQuestion>()

export function handOff(
  chatId: string,
  text: string,
  files: AttachmentPart[],
  model: ModelKey
) {
  handed.set(chatId, {
    message: {
      id: generateId(),
      role: "user",
      parts: questionParts(text, files),
    },
    model,
  })
}

export const handedOff = (chatId: string) => handed.get(chatId)

export const takeHandedOff = (chatId: string) => handed.delete(chatId)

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
