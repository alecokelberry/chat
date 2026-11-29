// The door to the chats: /api/chats/<id> and its sub-paths go to that chat's agent for a signed-in
// browser only, named after the user and the chat so no account reaches another's.
import { env } from "cloudflare:workers"
import { getAgentByName } from "agents"

import { getAuth } from "@/lib/auth/server"
import { AGENT_CHAT_ID, agentName } from "@/lib/chat/id"

const CHAT_PATH = /^\/api\/chats\/([^/]+)(?:\/|$)/

export async function routeChatRequest(
  request: Request
): Promise<Response | null> {
  const url = new URL(request.url)
  const id = CHAT_PATH.exec(url.pathname)?.[1]
  if (id === undefined) return null
  if (!AGENT_CHAT_ID.test(id)) return new Response(null, { status: 404 })
  // Browsers always send Origin on a WebSocket; a request without one isn't a page.
  const origin = request.headers.get("Origin")
  if (origin !== null && origin !== url.origin) {
    return new Response(null, { status: 403 })
  }
  const session = await getAuth().api.getSession({ headers: request.headers })
  if (session === null) return new Response(null, { status: 401 })
  const agent = await getAgentByName(
    env.ChatAgent,
    agentName({ userId: session.user.id, id })
  )
  return agent.fetch(request)
}
