// A chat's agent socket (Agents SDK's React hook): the layout's, when it was
// already warming this chat (warm-agent.tsx), else the chat screen's own.
import { use, useEffect, useRef, useState } from "react"
import { useAgent } from "agents/react"

import { WarmAgent } from "@/components/chat/warm-agent"

/** A chat's agent socket (the options of useAgent that differ by caller). */
function useChatSocket(
  id: string,
  options: {
    enabled?: boolean
    onOpen?: () => void
    onMessage?: (event: { data: unknown }) => void
  } = {}
) {
  return useAgent({
    agent: "ChatAgent",
    basePath: `api/chats/${id}`,
    ...options,
  })
}
export type Warm = { id: string; agent: ReturnType<typeof useChatSocket> }

/** Opens the chat's agent socket, and hands it up while it lives. */
export function Connection({
  id,
  onAgent,
}: {
  id: string
  onAgent: (warm: Warm | null) => void
}) {
  const agent = useChatSocket(id)
  useEffect(() => {
    onAgent({ id, agent })
    return () => onAgent(null)
  }, [id, agent, onAgent])
  return null
}

/** Chat `id`'s socket: the layout's, if it was warming that chat (it may be
 *  open already), else one of its own. `open` says it is, so a first send
 *  can go; `onMessage` hears the agent's own messages (list changed, chat
 *  deleted). */
export function useChatConnection(
  id: string,
  onMessage: (event: { data: unknown }) => void
) {
  const warm = use(WarmAgent)
  const shared = warm?.id === id ? warm.agent : null
  const [open, setOpen] = useState(false)
  const latest = useRef(onMessage)
  latest.current = onMessage
  const own = useChatSocket(id, {
    enabled: shared === null,
    onOpen: () => setOpen(true),
    onMessage: (event) => latest.current(event),
  })
  useEffect(() => {
    if (shared === null) return
    const message = (event: MessageEvent) => latest.current(event)
    const opened = () => setOpen(true)
    shared.addEventListener("message", message)
    if (shared.readyState === WebSocket.OPEN) opened()
    else shared.addEventListener("open", opened)
    return () => {
      shared.removeEventListener("message", message)
      shared.removeEventListener("open", opened)
    }
  }, [shared])
  return { agent: shared ?? own, open }
}
