// Search's preview pane (computer): the highlighted chat's thread, or a line about the highlighted action. Fetches after a short pause and keeps what it fetched.
import { useEffect, useRef, useState } from "react"
import type { UIMessage } from "ai"

import { actionOf } from "@/components/chat/search-actions"
import { useChatList } from "@/components/chat/chat-list"
import { ThreadPreview } from "@/components/chat/thread"
import { CommandPreview } from "@/components/ui/command"

const PREVIEW_AFTER = 120

export function SearchPreview({ id }: { id: string | null }) {
  const { chats } = useChatList()
  const cache = useRef(new Map<string, UIMessage[]>())
  const [shown, setShown] = useState<{
    id: string
    messages: UIMessage[] | null
  } | null>(null)
  useEffect(() => {
    if (id === null || actionOf(id) !== undefined) return
    const cached = cache.current.get(id)
    if (cached !== undefined) {
      setShown({ id, messages: cached })
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/chats/${id}/get-messages`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`${response.status}`)
          const messages: UIMessage[] = await response.json()
          cache.current.set(id, messages)
          setShown({ id, messages })
        })
        .catch(() => {
          if (!controller.signal.aborted) setShown({ id, messages: null })
        })
    }, PREVIEW_AFTER)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [id])
  const action = id === null ? undefined : actionOf(id)
  const title = chats.find((chat) => chat.id === shown?.id)?.title
  return (
    <CommandPreview aria-label="Preview">
      {action !== undefined ? (
        <p className="m-auto text-center text-sm text-muted-foreground">
          {action.note}
        </p>
      ) : (
        id !== null &&
        shown !== null &&
        (shown.messages === null ? (
          <p className="text-sm text-muted-foreground">
            Couldn’t load this chat
          </p>
        ) : shown.messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {title ?? "New chat"} has no messages yet
          </p>
        ) : (
          <ThreadPreview messages={shown.messages} />
        ))
      )}
    </CommandPreview>
  )
}
