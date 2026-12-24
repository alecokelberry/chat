import type { ChatOwner } from "@/lib/chat/store"

// A chat's id (a UUID the browser makes) and its agent's name `<user id>:<chat id>`. A private chat's id
// is a UUID behind "private-": it has no row or /c/<id> page, and its agent keeps nothing.
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"

export const CHAT_ID = new RegExp(`^${UUID}$`)

const PRIVATE = "private-"

export const AGENT_CHAT_ID = new RegExp(`^(?:${PRIVATE})?${UUID}$`)

export const newPrivateChatId = () => `${PRIVATE}${crypto.randomUUID()}`

export const isPrivateChat = (id: string) => id.startsWith(PRIVATE)

export const agentName = ({ userId, id }: ChatOwner) => `${userId}:${id}`

export function ownerOf(name: string): ChatOwner {
  const at = name.lastIndexOf(":")
  return { userId: name.slice(0, at), id: name.slice(at + 1) }
}

/** The header the Worker sets on a chat request to pass the signed-in session's id to the agent (route.ts). */
export const SESSION_HEADER = "x-chat-session"
