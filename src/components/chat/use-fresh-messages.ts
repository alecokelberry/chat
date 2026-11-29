// A chat shown from memory may be behind (the agent sends nothing on connect): refetches and swaps in the agent's copy
// unless the screen changed since.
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
      if (shown === opened.current && shown !== JSON.stringify(fresh))
        setMessages(fresh)
    })
    return () => {
      live = false
    }
  }, [id, setMessages])
}
