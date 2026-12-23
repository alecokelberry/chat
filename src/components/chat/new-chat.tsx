// A new chat's page for / and /private: greeting, composer and starters, centered under the header.
// Private flips between the two routes; the page owns what a send does (onSend). The draft and model
// cross the flip in `carried`, since each route mounts its own page.
import { useEffect, useRef, useState } from "react"
import { useNavigate } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { PrivateChatIcon } from "@/components/ui/chat-icons"
import { PillToggle } from "@/components/ui/pill-toggle"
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
  onSend,
}: {
  isPrivate: boolean
  /** The composer took focus: a send may come soon. */
  onWriting?: () => void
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
      className="grid min-h-0 flex-1 grid-rows-centered overflow-y-auto py-0 safe-area outline-hidden"
    >
      <PrivateToggle
        pressed={isPrivate}
        onFlip={() => {
          const current = composer.current?.draft()
          carried = current && { ...current, model }
        }}
      />
      <h1 className="self-end px-4 pb-7 text-center text-3xl font-medium">
        What can I help with?
      </h1>
      {/* Fixed height, so a growing draft never moves the heading; the Private note follows the composer down. */}
      <div
        className="mx-auto h-14.5 w-full max-w-composer px-2 sm:px-0"
        onFocus={onWriting}
      >
        <Composer
          ref={composer}
          initialDraft={draft}
          onDraft={setStarted}
          model={model}
          onModelChange={setModel}
          isPrivate={isPrivate}
          onSend={(text, files) => onSend(text, files, model)}
        />
        {isPrivate && (
          <p className="mt-3 flex items-center justify-center gap-1.5 px-2 text-center text-sm text-muted-foreground">
            <PrivateChatIcon aria-hidden className="size-3.5 shrink-0" />
            This chat won’t appear in your history.
          </p>
        )}
      </div>
      <div className="relative mx-auto w-full max-w-composer self-start px-2 sm:px-0">
        {!isPrivate && !started && (
          <ul
            aria-label="Starters"
            className="absolute inset-x-2 top-3 sm:inset-x-0"
          >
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
            <PillToggle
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
