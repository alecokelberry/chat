// The thread: a chat's messages, oldest first, in a log that opens at your last message (message-scroller.tsx).
// The markdown renderer loads in the browser only; import.meta.env.SSR drops it from the Worker's build.
import {
  lazy,
  memo,
  startTransition,
  Suspense,
  useEffect,
  useState,
} from "react"
import type { ReasoningUIPart, UIMessage } from "ai"
import {
  BrainIcon,
  CircleAlertIcon,
  GlobeIcon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
} from "lucide-react"

import { PendingReply } from "@/components/chat/pending-reply"
import { Question, QuestionBubble } from "@/components/chat/question"
import { ReplyActions } from "@/components/chat/reply-actions"
import { Sources } from "@/components/chat/sources"
import { Button } from "@/components/ui/button"
import { Message, MessageContent } from "@/components/ui/message"
import { Step } from "@/components/chat/step"
import { Trace } from "@/components/ui/trace"
import { appActionsOf, type AppActionStep } from "@/lib/chat/app-action"
import { attachmentsOf } from "@/lib/chat/documents"
import { answeredBy, thoughtFor } from "@/lib/chat/reply-metadata"
import {
  searchedLabel,
  searchesOf,
  sourceGroupsOf,
  sourcesOf,
  type Search,
} from "@/lib/chat/searches"
import {
  MessageScroller,
  MessageScrollerItem,
} from "@/components/ui/message-scroller"
import type { ModelKey } from "@/lib/ai/models"
import type { AttachmentPart } from "@/lib/chat/attachments"

const Reply = import.meta.env.SSR ? () => null : loadReply()

function loadReply() {
  const reply = import("@/components/chat/reply")
  return lazy(() => reply)
}

export const textOf = (message: UIMessage) =>
  message.parts.map((part) => (part.type === "text" ? part.text : "")).join("")

const thoughtsOf = (message: UIMessage) =>
  message.parts.filter(
    (part): part is ReasoningUIPart => part.type === "reasoning"
  )

const isWordless = (message: UIMessage) =>
  textOf(message) === "" && thoughtsOf(message).length === 0

function isWaiting(message: UIMessage) {
  if (!isWordless(message)) return false
  const searches = searchesOf(message)
  return (
    !searches.some((search) => search.running) &&
    !appActionsOf(message).some((action) => action.running)
  )
}

const isBlank = (message: UIMessage) =>
  isWordless(message) &&
  searchesOf(message).length === 0 &&
  appActionsOf(message).length === 0

// A long chat draws its last few messages first and the older ones right after, in a transition that taps and typing interrupt: the screen is ready sooner, and every turn is still in the page (never virtualized).
// MessageScroller holds the view at the last question while the older turns arrive above it.
const FIRST_DRAW = 4

const linkedTurn = (messages: UIMessage[], id: string | undefined) =>
  messages.some((message) => message.id === id) ? id : undefined

// An older message has to be in the page to open at, so a chat with a target draws every turn at once.
const drawnTurns = (messages: UIMessage[], all: boolean) =>
  all ? messages : messages.slice(-FIRST_DRAW)

export function Thread({
  messages,
  opensAt,
  busy,
  stopped,
  error,
  onRetry,
  model,
  onModelChange,
  onEdit,
}: {
  messages: UIMessage[]
  /** A message to open the chat at, when it is in the chat (Files' Open chat); else the last question. */
  opensAt?: string
  busy: boolean
  stopped: boolean
  error: string | undefined
  onRetry: () => void
  model: ModelKey
  onModelChange: (model: ModelKey) => void
  onEdit: (id: string, text: string, attachments: AttachmentPart[]) => void
}) {
  const [filled, setFilled] = useState(false)
  useEffect(() => startTransition(() => setFilled(true)), [])
  const last = messages.at(-1)
  const waiting = busy && (last?.role !== "assistant" || isWaiting(last))
  const target = linkedTurn(messages, opensAt)
  const drawn = drawnTurns(messages, filled || target !== undefined)
  return (
    <MessageScroller
      role="log"
      aria-label="Messages"
      aria-busy={busy}
      opensAt={target}
      className="flex-1"
    >
      {drawn.map((message) =>
        message.role === "user" ? (
          <MessageScrollerItem
            key={message.id}
            anchor
            data-message={message.id}
          >
            <QuestionMessage
              message={message}
              busy={busy}
              model={model}
              onModelChange={onModelChange}
              onEdit={onEdit}
            />
          </MessageScrollerItem>
        ) : isBlank(message) ? null : (
          <MessageScrollerItem key={message.id} data-message={message.id}>
            <ReplyMessage
              message={message}
              streaming={busy && message === last}
              stopped={stopped && message === last}
              latest={message === last}
              onRetry={
                message === last && error === undefined ? onRetry : undefined
              }
            />
          </MessageScrollerItem>
        )
      )}
      {waiting && error === undefined && <PendingReply />}
      {error === undefined && (
        <Unanswered
          last={busy ? undefined : last}
          stopped={stopped}
          onRetry={onRetry}
        />
      )}
      {error !== undefined && (
        <div
          role="alert"
          className="flex min-h-8 items-center gap-2 text-muted-foreground"
        >
          <CircleAlertIcon aria-hidden className="size-4 text-destructive" />
          {error}
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            data-agent-confirm="Asks the model again for this reply"
          >
            <RefreshCwIcon data-icon="inline-start" aria-hidden />
            Retry
          </Button>
        </div>
      )}
    </MessageScroller>
  )
}

// A question with no reply under it: stopped before the first word, or never answered.
function Unanswered({
  last,
  stopped,
  onRetry,
}: {
  last: UIMessage | undefined
  stopped: boolean
  onRetry: () => void
}) {
  if (last === undefined || (last.role !== "user" && !isBlank(last)))
    return null
  return (
    <div
      role="status"
      className="flex min-h-8 items-center gap-2 text-muted-foreground"
    >
      {stopped ? "Stopped" : "No reply"}
      <Button
        variant="outline"
        size="sm"
        onClick={onRetry}
        data-agent-confirm="Asks the model again for this reply"
      >
        <RefreshCwIcon data-icon="inline-start" aria-hidden />
        Retry
      </Button>
    </div>
  )
}

export function ThreadPreview({ messages }: { messages: UIMessage[] }) {
  return (
    <div className="flex flex-col gap-6">
      {messages.map((message) => {
        const text = textOf(message)
        if (text === "") return null
        return message.role === "user" ? (
          <QuestionBubble key={message.id}>{text}</QuestionBubble>
        ) : (
          <article key={message.id} aria-label="Reply">
            <Suspense>
              <Reply text={text} streaming={false} stopped={false} />
            </Suspense>
          </article>
        )
      })}
    </div>
  )
}

// memo kept on both message parts: the compiler caches the whole mapped list, not each item, so without memo every older turn would re-render on each streamed chunk.
const QuestionMessage = memo(function QuestionMessage({
  message,
  busy,
  model,
  onModelChange,
  onEdit,
}: {
  message: UIMessage
  busy: boolean
  model: ModelKey
  onModelChange: (model: ModelKey) => void
  onEdit: (id: string, text: string, attachments: AttachmentPart[]) => void
}) {
  return (
    <Question
      text={textOf(message)}
      attachments={attachmentsOf(message)}
      busy={busy}
      model={model}
      onModelChange={onModelChange}
      onEdit={(text, attachments) => onEdit(message.id, text, attachments)}
    />
  )
})

const ReplyMessage = memo(function ReplyMessage({
  message,
  streaming,
  stopped,
  latest,
  onRetry,
}: {
  message: UIMessage
  streaming: boolean
  stopped: boolean
  latest: boolean
  onRetry: (() => void) | undefined
}) {
  const text = textOf(message)
  const searches = searchesOf(message)
  const sourceCount = sourcesOf(searches).length
  const actions = appActionsOf(message)
  return (
    <Message>
      <MessageContent>
        <Trace className="empty:hidden">
          <Thinking message={message} running={streaming && text === ""} />
          <Searching
            searches={streaming ? searches : searches.filter(unsourced)}
            running={streaming && searches.some((search) => search.running)}
          />
          {actions.map((action, i) => (
            <Acting
              key={i}
              action={action}
              running={streaming && action.running}
            />
          ))}
        </Trace>
        {text !== "" && (
          <article aria-label="Reply">
            <Suspense>
              <Reply text={text} streaming={streaming} stopped={stopped} />
            </Suspense>
          </article>
        )}
        {!streaming && (
          <Sources groups={sourceGroupsOf(searches)} count={sourceCount} />
        )}
        {!streaming && (
          <ReplyActions
            text={text}
            latest={latest}
            answeredBy={answeredBy(message.metadata)}
            onRetry={onRetry}
          />
        )}
      </MessageContent>
    </Message>
  )
})

function Thinking({
  message,
  running,
}: {
  message: UIMessage
  running: boolean
}) {
  const thoughts = thoughtsOf(message)
  const text = thoughts
    .map((part) => part.text.trim())
    .filter(Boolean)
    .join("\n\n")
  if (thoughts.length === 0 || (!running && text === "")) return null
  return (
    <Step
      icon={<BrainIcon />}
      label={running ? "Thinking…" : thoughtFor(message.metadata)}
      running={running}
    >
      {text}
    </Step>
  )
}

// An app action the model took (the theme switched), or tried to.
function Acting({
  action,
  running,
}: {
  action: AppActionStep
  running: boolean
}) {
  return (
    <Step
      icon={<SlidersHorizontalIcon />}
      label={action.running && !running ? "Theme change stopped" : action.label}
      running={running}
    >
      {action.detail}
    </Step>
  )
}

// Once a reply finishes, the Sources button covers searches with results; only the failed or empty ones keep their step.
const unsourced = (search: Search) => search.results.length === 0

function Searching({
  searches,
  running,
}: {
  searches: Search[]
  running: boolean
}) {
  if (searches.length === 0) return null
  return (
    <Step
      icon={<GlobeIcon />}
      label={searchedLabel(searches, running)}
      running={running}
    >
      <ul className="flex flex-col gap-3 whitespace-normal">
        {searches.map((search, i) => (
          <li key={i} className="flex flex-col gap-1">
            <span className="wrap-anywhere text-foreground">
              {search.kind === "read" ? `Read ${search.query}` : search.query}
            </span>
            {search.error !== undefined ? (
              <span>{search.error}</span>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {search.results.map((result) => (
                  <li key={result.url} className="min-w-0 truncate">
                    {result.title} · {result.site}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Step>
  )
}
