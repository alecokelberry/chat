// A chat's agent socket (Agents SDK's React hook): the layout's, when it was
// already warming this chat (warm-agent.tsx), else the chat screen's own.
import { use, useEffect, useRef, useState } from "react"
import { useAgent } from "agents/react"

import { WarmAgent } from "@/components/chat/warm-agent"
import { CHATS_CHANGED } from "@/lib/chat/events"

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
export type Socket = ReturnType<typeof useChatSocket>
export type Warm = { id: string; agent: Socket }

/** Opens the chat's agent socket, hands it up while it lives, and passes on
 *  CHATS_CHANGED (the layout's to hear, warm-agent.tsx). */
export function Connection({
  id,
  onAgent,
  onListChanged,
}: {
  id: string
  onAgent: (id: string, agent: Socket | null) => void
  onListChanged: () => Promise<void>
}) {
  const latest = useRef(onListChanged)
  latest.current = onListChanged
  const agent = useChatSocket(id, {
    onMessage: (event) => {
      if (event.data === CHATS_CHANGED) void latest.current()
    },
  })
  useEffect(() => {
    onAgent(id, agent)
    return () => onAgent(id, null)
  }, [id, agent, onAgent])
  return null
}

/** Chat `id`'s socket: the layout's, if it was warming that chat (it may be
 *  open already), else one of its own. `open` says it is. `held` says it is
 *  the layout's, which outlives this screen, so a send queued on it before
 *  it opens still goes. Both turn true after mount. `onMessage` hears the
 *  agent's own messages (list changed, chat deleted). */
export function useChatConnection(
  id: string,
  onMessage: (event: { data: unknown }) => void
) {
  const warm = use(WarmAgent)
  // Chosen once: swapping to a layout socket that arrives late would close this one, and the reply on it.
  const [takesWarm] = useState(warm?.id === id)
  const shared = takesWarm && warm?.id === id ? warm.agent : null
  const [open, setOpen] = useState(false)
  const [held, setHeld] = useState(false)
  const latest = useRef(onMessage)
  latest.current = onMessage
  const own = useChatSocket(id, {
    enabled: shared === null,
    onOpen: () => setOpen(true),
    onMessage: (event) => {
      // A layout socket that came late hears CHATS_CHANGED too (Connection).
      const heard = warm?.id === id && warm.agent.readyState === WebSocket.OPEN
      if (event.data !== CHATS_CHANGED || !heard) latest.current(event)
    },
  })
  useEffect(() => {
    if (shared === null) return
    // oxlint-disable-next-line react/set-state-in-effect -- a first send waits a commit: StrictMode's dev remount aborts one made in the first (#318)
    setHeld(true)
    // The layout hears its sockets' CHATS_CHANGED (Connection).
    const message = (event: MessageEvent) => {
      if (event.data !== CHATS_CHANGED) latest.current(event)
    }
    const opened = () => setOpen(true)
    shared.addEventListener("message", message)
    if (shared.readyState === WebSocket.OPEN) opened()
    else shared.addEventListener("open", opened)
    return () => {
      shared.removeEventListener("message", message)
      shared.removeEventListener("open", opened)
    }
  }, [shared])
  return { agent: shared ?? own, open, held }
}
