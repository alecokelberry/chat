// What the model is sent of a chat each turn: old thinking and tool calls pruned (pruneMessages),
// images as the chosen model takes them, then fitted to HISTORY_BUDGET characters by dropping the
// oldest turns. Pure; what the thread shows is untouched.
import {
  convertToModelMessages,
  pruneMessages,
  type ModelMessage,
  type UIMessage,
} from "ai"

import { attachmentOf, documentPrompt, isDocument } from "@/lib/chat/documents"

const HISTORY_BUDGET = 150_000

const IMAGE_COST = 8_000

export async function modelMessages(
  messages: UIMessage[],
  seesImages: boolean
): Promise<ModelMessage[]> {
  return pruneMessages({
    messages: await convertToModelMessages(
      fitHistory(messages.map((message) => imagesFor(message, seesImages))),
      {
        convertDataPart: (part) =>
          isDocument(part)
            ? { type: "text", text: documentPrompt(part.data) }
            : undefined,
      }
    ),
    reasoning: "before-last-message",
    toolCalls: "before-last-2-messages",
  })
}

function imagesFor(message: UIMessage, seesImages: boolean): UIMessage {
  return {
    ...message,
    parts: message.parts.flatMap((part): UIMessage["parts"] => {
      if (part.type !== "file") return [part]
      const attachment = attachmentOf(part)
      if (attachment?.kind !== "image") return []
      if (seesImages) return [attachment.part]
      return [{ type: "text", text: `[image: ${attachment.name}]` }]
    }),
  }
}

type Part = UIMessage["parts"][number]

function partSize(part: Part): number {
  if (part.type === "text") return part.text.length
  if (isDocument(part)) return documentPrompt(part.data).length
  if (attachmentOf(part)?.kind === "image") return IMAGE_COST
  return 0
}

const messageSize = (message: UIMessage) =>
  message.parts.reduce((sum, part) => sum + partSize(part), 0)

export const historySize = (messages: UIMessage[]) =>
  messages.reduce((sum, message) => sum + messageSize(message), 0)

export function fitHistory(
  messages: UIMessage[],
  budget = HISTORY_BUDGET
): UIMessage[] {
  let size = historySize(messages)
  const last = messages.findLastIndex((message) => message.role === "user")
  if (size <= budget || last <= 0) return messages
  let start = 0
  for (const [index, message] of messages.entries()) {
    if (index >= last || (size <= budget && message.role === "user")) break
    size -= messageSize(message)
    start = index + 1
  }
  return messages.slice(start)
}
