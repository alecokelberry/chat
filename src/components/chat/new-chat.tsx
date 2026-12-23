// A new chat's page for / and /private: greeting and starters stacked above the composer, which is docked at the bottom as in a saved chat.
// Private flips between the two routes; the page owns what a send does (onSend). The draft and model
// cross the flip in `carried`, since each route mounts its own page.
import { useEffect, useRef, useState } from "react"
import { useNavigate } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { PrivateChatIcon } from "@/components/ui/chat-icons"
import { Toggle } from "@/components/ui/toggle"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Composer,
  type ComposerDraft,
  type ComposerHandle,
} from "@/components/chat/composer"
import { DEFAULT_MODEL, type ModelKey } from "@/lib/ai/models"
import type { AttachmentPart } from "@/lib/chat/attachments"
import { STARTERS } from "@/lib/chat/starters"

type Draft = ComposerDraft & { model: ModelKey }

/** The draft on its way from one new chat page to the other as Private flips. */
let carried: Draft | undefined

export function NewChat({
  isPrivate,
  onWriting,
  connecting,
  onSend,
}: {
  isPrivate: boolean
  /** The composer took focus: a send may come soon. */
  onWriting?: () => void
  /** The chat's socket isn't up yet: a press of Send is held until it is. */
  connecting?: boolean
  onSend: (text: string, files: AttachmentPart[], model: ModelKey) => void
}) {
  const [draft] = useState(() => carried)
  useEffect(() => {
    carried = undefined
  }, [])
  const [model, setModel] = useState(draft?.model ?? DEFAULT_MODEL)
  const [started, setStarted] = useState(false)
  const composer = useRef<ComposerHandle>(null)
  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto safe-area outline-hidden"
    >
      <PrivateToggle
        pressed={isPrivate}
        onFlip={() => {
          const current = composer.current?.draft()
          carried = current && { ...current, model }
        }}
      />
      {/* Gives way when space is short (a phone's keyboard): the starters go first, then this area scrolls, so the composer below never leaves the screen. mt-auto, not justify-end, so a scrolled area keeps its top reachable. */}
      <div className="size-container mx-auto flex min-h-0 w-full max-w-composer flex-1 flex-col overflow-y-auto px-2 pt-header sm:px-0">
        <h1 className="mt-auto px-4 pb-6 text-center text-3xl font-medium">
          What can I help with?
        </h1>
        {!isPrivate && !started && (
          <ul aria-label="Starters" className="pb-3 short:hidden">
            {STARTERS.map(({ icon: Icon, text }) => (
              <li key={text}>
                <Button
                  variant="starter"
                  size="none"
                  onClick={() => composer.current?.fill(text)}
                >
                  <Icon data-icon="inline-start" aria-hidden />
                  {text}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div
        className="mx-auto w-full max-w-composer px-2 pb-2 sm:px-0"
        onFocus={onWriting}
      >
        <Composer
          ref={composer}
          initialDraft={draft}
          onDraft={setStarted}
          model={model}
          onModelChange={setModel}
          isPrivate={isPrivate}
          connecting={connecting}
          onSend={(text, files) => onSend(text, files, model)}
        />
        {isPrivate && (
          <p className="mt-3 flex items-center justify-center gap-1.5 px-2 text-center text-sm text-muted-foreground">
            <PrivateChatIcon aria-hidden className="size-3.5 shrink-0" />
            This chat won’t appear in your history.
          </p>
        )}
      </div>
    </main>
  )
}

function PrivateToggle({
  pressed,
  onFlip,
}: {
  pressed: boolean
  onFlip: () => void
}) {
  const navigate = useNavigate()
  const [on, setOn] = useState(pressed)
  return (
    <div className="absolute end-4 top-0 z-10 box-content flex h-header items-center pt-safe">
      <Tooltip type="label">
        <TooltipTrigger
          render={
            <Toggle
              variant="pill"
              pressed={on}
              onPressedChange={(next) => {
                setOn(next)
                onFlip()
                void navigate({ to: next ? "/private" : "/" })
              }}
            />
          }
        >
          <PrivateChatIcon aria-hidden />
          Private
        </TooltipTrigger>
        <TooltipContent side="bottom">Private chat</TooltipContent>
      </Tooltip>
    </div>
  )
}
