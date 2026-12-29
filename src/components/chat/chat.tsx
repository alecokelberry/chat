// A chat's thread and composer, live over a WebSocket to the chat's agent
// (src/lib/chat/agent.ts). A new chat finds its first question handed over in
// memory (src/lib/chat/first-question.ts) and sends it at once on the layout's
// socket, else once its own opens, showing it with the waiting marker from the
// moment of Send; a reload mid-reply resumes the stream.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { useRouter, useSearch } from "@tanstack/react-router"
import { useAgentChat } from "@cloudflare/ai-chat/react"
import type { ChatStatus } from "ai"

import { useListChanged } from "@/components/chat/chat-list"
import { Composer, type ComposerHandle } from "@/components/chat/composer"
import { Thread, textOf } from "@/components/chat/thread"
import { useChatConnection } from "@/components/chat/chat-socket"
import { useFreshMessages } from "@/components/chat/use-fresh-messages"
import { Page } from "@/components/page"
import { toast } from "@/components/ui/toast"
import { shownTheme, showTheme } from "@/components/ui/preferences"
import { lastModel, type ModelKey } from "@/lib/ai/models"
import { readAppAction, sentBody } from "@/lib/chat/app-action"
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
    <Page className="flex min-h-0 flex-1 flex-col safe-area pt-0 max-md:-mt-header-full">
      {children}
    </Page>
  )
}

export function ChatHeaderBar({ children }: { children: ReactNode }) {
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 box-content flex h-header items-center justify-center px-4 pt-safe max-md:ps-16">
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

/** Each send and Retry says the tab's theme, so an app action's result can say what it was before. */
const askedFrom = () => ({ body: sentBody(shownTheme()) })

/** Does what the agent asked this tab to do (src/lib/chat/app-action.ts); anything else on the socket is not for it. */
function runAppAction(data: unknown) {
  const action = readAppAction(data)
  if (action === null) return
  try {
    showTheme(action.to)
  } catch {
    toast.error("Couldn't change the theme.")
  }
}

const CONNECT_MS = 8000

/** True once a send has waited `CONNECT_MS` on a socket that won't open; `again` starts the wait over (#587). */
function useConnectTimeout(waiting: boolean) {
  const [attempt, setAttempt] = useState(0)
  const [stalledAt, setStalledAt] = useState(-1)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setStalledAt(attempt), CONNECT_MS)
    return () => clearTimeout(timer)
  }, [waiting, attempt])
  return {
    stalled: waiting && stalledAt === attempt,
    again: () => setAttempt(attempt + 1),
  }
}

function shownError(
  loadFailed: boolean,
  stalled: boolean,
  status: ChatStatus,
  error: Error | undefined
) {
  if (loadFailed) return "Couldn't load this chat."
  if (stalled) return "Can't connect."
  if (status === "error") return error?.message ?? "Request failed."
}

const replying = (status: ChatStatus, isStreaming: boolean) =>
  status === "submitted" || status === "streaming" || isStreaming

export function Chat({ id, isPrivate }: { id: string; isPrivate?: boolean }) {
  const [first] = useState(() => handedOff(id))
  const isNew = first !== undefined
  const router = useRouter()
  const listChanged = useListChanged()
  const { data, m: opensAt } = useSearch({ from: "/_app" })
  // The first send waits for `open` or `held`: one made in the first commit
  // is lost to StrictMode's dev remount (#318), and one queued on this screen's
  // own socket dies with it if the screen is left before it opens (#490; a new
  // chat's Send waits for the layout's socket, #493).
  const { agent, open, held } = useChatConnection(id, (event) => {
    runAppAction(event.data)
    if (event.data === CHATS_CHANGED) void listChanged()
    if (event.data === CHAT_DELETED) {
      forget(id)
      void listChanged()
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
  const fresh = useFreshMessages({
    id,
    enabled: !isNew && isPrivate !== true,
    open,
    messages,
    setMessages,
  })
  const [dropped, setDropped] = useState(false)
  const waiting = shownThread(
    dropped ? undefined : first?.message,
    messages,
    status
  )
  const connection = useConnectTimeout(waiting.unsent && !open)
  const sent = useRef(false)
  const composer = useRef<ComposerHandle>(null)
  useEffect(() => {
    if (isPrivate !== true) remember(id, messages)
  }, [id, isPrivate, messages])
  const [stopped, setStopped] = useState(false)
  const [model, setModel] = useState(first?.model ?? lastModel(messages).key)

  useEffect(() => {
    if (first === undefined || dropped || sent.current || !(open || held))
      return
    sent.current = true
    takeHandedOff(id)
    // The question shown while waiting is the one sent, so the thread swaps nothing.
    void sendMessage(
      {
        id: first.message.id,
        parts: first.message.parts,
        metadata: sentWith(first.model),
      },
      askedFrom()
    )
  }, [first, dropped, sendMessage, id, open, held])

  const previewing = previewEnabled && data !== undefined
  const { thread } = waiting
  const shown = previewMessages(thread, data)
  const onEdit = (
    messageId: string,
    text: string,
    attachments: AttachmentPart[]
  ) => {
    if (previewing) return
    setStopped(false)
    void sendMessage(
      {
        parts: questionParts(text, attachments),
        messageId,
        metadata: sentWith(model),
      },
      askedFrom()
    )
  }
  const busy = waiting.unsent || replying(status, isStreaming)
  return (
    <>
      <Thread
        messages={shown}
        opensAt={opensAt}
        busy={busy}
        stopped={stopped}
        error={shownError(fresh.failed, connection.stalled, status, error)}
        onRetry={() => {
          if (previewing) return
          if (fresh.failed) return void fresh.retry()
          if (connection.stalled) {
            agent.reconnect()
            return connection.again()
          }
          setStopped(false)
          void regenerate(askedFrom())
        }}
        model={model}
        onModelChange={setModel}
        onEdit={onEdit}
      />
      <div className="mx-auto w-full max-w-composer px-2 pb-2 sm:px-0">
        <Composer
          ref={composer}
          connecting={!(open || held)}
          isPrivate={isPrivate}
          focusOnMount={isNew}
          busy={busy}
          model={model}
          onModelChange={setModel}
          onSend={(text, files) => {
            if (previewing) return
            setStopped(false)
            void sendMessage(
              {
                parts: questionParts(text, files),
                metadata: sentWith(model),
              },
              askedFrom()
            )
          }}
          onStop={() => {
            if (waiting.unsent) {
              // Never sent, so nothing runs: take the question back (#587).
              takeHandedOff(id)
              setDropped(true)
              // Never over words typed since.
              if (composer.current?.draft().text.trim() === "" && first)
                composer.current.fill(textOf(first.message))
              return
            }
            setStopped(true)
            return stop()
          }}
        />
      </div>
    </>
  )
}
