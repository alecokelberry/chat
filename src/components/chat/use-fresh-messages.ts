// A chat shown from memory (src/lib/chat/messages-cache.ts) may be behind:
// the agent sends nothing when a socket connects, so a reply another tab
// added would stay unseen. Once such a chat shows, this looks at the agent
// and swaps in what it holds, unless the screen has changed since (a send,
// a streaming reply, a live broadcast), which is then the newer word.
import { useEffect, useRef } from "react"
import type { UIMessage } from "ai"

import { isStale, refetch } from "@/lib/chat/messages-cache"

export function useFreshMessages({
  id,
  enabled,
  messages,
  setMessages,
}: {
  id: string
  enabled: boolean
  messages: UIMessage[]
  setMessages: (messages: UIMessage[]) => void
}) {
  // Read while rendering, before the screen's own effects refresh memory.
  const stale = useRef(enabled && isStale(id))
  const opened = useRef(JSON.stringify(messages))
  const latest = useRef(messages)
  latest.current = messages
  useEffect(() => {
    if (!stale.current) return
    let live = true
    void refetch(id).then((fresh) => {
      if (!live || fresh === null) return
      const shown = JSON.stringify(latest.current)
      // Nothing changed on screen since it opened, and the agent differs.
      if (shown === opened.current && shown !== JSON.stringify(fresh))
        setMessages(fresh)
    })
    return () => {
      live = false
    }
  }, [id, setMessages])
}
