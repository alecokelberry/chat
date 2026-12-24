// A chat shown from memory may be behind (the agent sends nothing on connect): once its socket is open, so nothing falls
// between the two, refetches and swaps in the agent's copy, unless the screen changed since.
import { useEffect, useEffectEvent, useRef, useState } from "react"
import type { UIMessage } from "ai"

import { isStale, loadFailed, refetch } from "@/lib/chat/messages-cache"

export function useFreshMessages({
  id,
  enabled,
  open,
  messages,
  setMessages,
}: {
  id: string
  enabled: boolean
  open: boolean
  messages: UIMessage[]
  setMessages: (messages: UIMessage[]) => void
}) {
  const stale = useRef(enabled && isStale(id))
  const [failed, setFailed] = useState(() => enabled && loadFailed(id))
  const opened = useRef(JSON.stringify(messages))
  // useAgentChat hands back a new setMessages on many renders, so an effect that depends on it would ask again each time.
  const swapIn = useEffectEvent((fresh: UIMessage[]) => {
    const shown = JSON.stringify(messages)
    if (shown === opened.current && shown !== JSON.stringify(fresh))
      setMessages(fresh)
  })
  useEffect(() => {
    if (!stale.current || !open) return
    let live = true
    void refetch(id).then((fresh) => {
      if (!live) return
      setFailed(fresh === null)
      if (fresh !== null) swapIn(fresh)
    })
    return () => {
      live = false
    }
  }, [id, open])
  async function retry() {
    const fresh = await refetch(id)
    setFailed(fresh === null)
    if (fresh !== null && messages.length === 0) setMessages(fresh)
  }
  return { failed: failed && messages.length === 0, retry }
}
