// A chat's thread and composer, live over a WebSocket to the chat's agent
// (src/lib/chat/agent.ts). A new chat finds its first question handed over in
// memory (src/lib/chat/first-question.ts) and sends it at once on the layout's
// socket, else once its own opens, showing it with the waiting marker from the
// moment of Send; a reload mid-reply resumes the stream.
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useRouter, useSearch } from "@tanstack/react-router"
import { useAgentChat } from "@cloudflare/ai-chat/react"
import type { ChatStatus } from "ai"

import { useListChanged } from "@/components/chat/chat-list"
import { Composer } from "@/components/chat/composer"
import { Thread } from "@/components/chat/thread"
import { useChatConnection } from "@/components/chat/chat-socket"
import { useFreshMessages } from "@/components/chat/use-fresh-messages"
import { lastModel, type ModelKey } from "@/lib/ai/models"
import { questionParts, type AttachmentPart } from "@/lib/chat/attachments"
import { CHAT_DELETED, CHATS_CHANGED } from "@/lib/chat/events"
import {
  handedOff,
  shownThread,
  takeHandedOff,
} from "@/lib/chat/first-question"
import { forget, loadMessages, remember } from "@/lib/chat/messages-cache"
import { previewEnabled, previewMessages } from "@/lib/dev/worst-case"

export function ChatPage({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col safe-area pt-0 outline-hidden"
    >
      {children}
    </main>
  )
}

export function ChatHeaderBar({ children }: { children: ReactNode }) {
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 box-content flex h-header items-center justify-center px-22 pt-safe md:bg-linear-to-b md:from-background md:from-60%">
      {children}
    </header>
  )
}

function initialMessages(id: string, isNew: boolean, isPrivate: boolean) {
  if (isNew) return null
  return isPrivate ? undefined : () => loadMessages(id)
}

const sentWith = (model: ModelKey) => ({
  model,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
})

const replying = (status: ChatStatus, isStreaming: boolean) =>
  status === "submitted" || status === "streaming" || isStreaming

export const Chat = memo(function Chat({
  id,
  isPrivate,
}: {
  id: string
  isPrivate?: boolean
}) {
  const [first] = useState(() => handedOff(id))
  const isNew = first !== undefined
  const router = useRouter()
  const listChanged = useListChanged()
  const { data } = useSearch({ from: "/_app" })
  // The first send waits for `open` or `held`: one made in the first commit
  // is lost to StrictMode's dev remount (#318), and one queued on this screen's
  // own socket dies with it if the screen is left before it opens (#490; a new
  // chat's Send waits for the layout's socket, #493).
  const { agent, open, held } = useChatConnection(id, (event) => {
    if (event.data === CHATS_CHANGED) void listChanged()
    if (event.data === CHAT_DELETED) {
      forget(id)
      void router.navigate({ to: "/" })
    }
  })
  const {
    messages,
    sendMessage,
    setMessages,
    regenerate,
    stop,
    status,
    error,
    isStreaming,
  } = useAgentChat({
    agent,
    getInitialMessages: initialMessages(id, isNew, isPrivate === true),
    // Resuming a new chat races its first send and ends it early.
    resume: !isNew,
    syncMessagesToServer: false,
  })
  useFreshMessages({
    id,
    enabled: !isNew && isPrivate !== true,
    open,
    messages,
    setMessages,
  })
  const waiting = shownThread(first?.message, messages, status)
  const sent = useRef(false)
  useEffect(() => {
    if (isPrivate !== true) remember(id, messages)
  }, [id, isPrivate, messages])
  const [stopped, setStopped] = useState(false)
  const [model, setModel] = useState(first?.model ?? lastModel(messages).key)

  useEffect(() => {
    if (first === undefined || sent.current || !(open || held)) return
    sent.current = true
    takeHandedOff(id)
    // The question shown while waiting is the one sent, so the thread swaps nothing.
    void sendMessage({
      id: first.message.id,
      parts: first.message.parts,
      metadata: sentWith(first.model),
    })
  }, [first, sendMessage, id, open, held])

  const previewing = previewEnabled && data !== undefined
  const { thread } = waiting
  const shown = useMemo(() => previewMessages(thread, data), [thread, data])
  const onEdit = useCallback(
    (messageId: string, text: string, attachments: AttachmentPart[]) => {
      if (previewing) return
      setStopped(false)
      void sendMessage({
        parts: questionParts(text, attachments),
        messageId,
        metadata: sentWith(model),
      })
    },
    [previewing, sendMessage, model]
  )
  const busy = waiting.unsent || replying(status, isStreaming)
  return (
    <>
      <Thread
        messages={shown}
        busy={busy}
        stopped={stopped}
        error={
          status === "error" ? (error?.message ?? "Request failed.") : undefined
        }
        onRetry={() => {
          if (previewing) return
          setStopped(false)
          void regenerate()
        }}
        model={model}
        onModelChange={setModel}
        onEdit={onEdit}
      />
      <div className="mx-auto w-full max-w-composer px-2 pb-2 sm:px-0">
        <Composer
          isPrivate={isPrivate}
          focusOnMount={isNew}
          busy={busy}
          model={model}
          onModelChange={setModel}
          onSend={(text, files) => {
            if (previewing) return
            setStopped(false)
            void sendMessage({
              parts: questionParts(text, files),
              metadata: sentWith(model),
            })
          }}
          onStop={() => {
            if (waiting.unsent) return
            setStopped(true)
            return stop()
          }}
        />
      </div>
    </>
  )
})
