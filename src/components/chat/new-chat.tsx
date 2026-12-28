// A new chat's page for / and /private: greeting, starters and composer share one left edge. On a phone the composer docks at the bottom as in a saved chat, the starters sit right above it, and the greeting is centered in the space above them; on a computer the three sit together in the middle of the column.
// The composer's Private toggle flips between the two routes; the page owns what a send does (onSend). The draft and model
// cross the flip in `carried`, since each route mounts its own page.
import { useEffect, useRef, useState } from "react"
import { getRouteApi, useNavigate } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { PrivateChatIcon } from "@/components/ui/chat-icons"
import { Page } from "@/components/page"
import { Toggle } from "@/components/ui/toggle"
import {
  Composer,
  type ComposerDraft,
  type ComposerHandle,
} from "@/components/chat/composer"
import { DEFAULT_MODEL, type ModelKey } from "@/lib/ai/models"
import type { AttachmentPart } from "@/lib/chat/attachments"
import { previewAccount } from "@/lib/dev/worst-case"
import { STARTERS } from "@/lib/chat/starters"
import { browserTimeZone, greeting, hourIn, saveTimeZone } from "@/lib/greeting"

const app = getRouteApi("/_app")

type Draft = ComposerDraft & { model: ModelKey }

/** The draft on its way from one new chat page to the other as Private flips. */
let carried: Draft | undefined

/** "Good evening, Alec": the hour in the zone the cookie holds (known when the server renders it), else "Hi, Alec" until the browser reports its own zone, once. */
function useGreeting() {
  const { user } = app.useLoaderData()
  const { data } = app.useSearch()
  const { timeZone } = app.useRouteContext()
  const [hour, setHour] = useState(() => hourIn(timeZone))
  useEffect(() => {
    // The browser's own zone and clock, known only here: this also settles an hour that turned between the server's render and now.
    const own = browserTimeZone()
    if (own !== timeZone) saveTimeZone(own)
    // oxlint-disable-next-line react/set-state-in-effect -- the browser's zone is known only here, and the heading corrects once
    setHour(hourIn(own))
  }, [timeZone])
  return greeting(hour, previewAccount(user, data).name)
}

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
  const hello = useGreeting()
  const [model, setModel] = useState(draft?.model ?? DEFAULT_MODEL)
  const [started, setStarted] = useState(false)
  const composer = useRef<ComposerHandle>(null)
  const navigate = useNavigate()
  return (
    <Page className="flex min-h-0 flex-1 flex-col overflow-y-auto safe-area">
      {/* On a computer it is as tall as its content and the auto margins above and below centre it with the composer. Gives way when space is short (a phone's keyboard, also a turned phone, where the shell is only the strip above it): the starters go first, then this area scrolls, so the composer below never leaves the screen. mt-auto, not justify-end, so a scrolled area keeps its top reachable. */}
      <div className="mx-auto flex min-h-0 w-full max-w-composer flex-1 flex-col overflow-y-auto px-2 max-md:size-container sm:px-0 md:mt-auto md:flex-none md:overflow-visible md:pt-0 fitted:size-container fitted:mt-0 fitted:flex-1 fitted:overflow-y-auto">
        <div className="max-md:my-auto max-md:text-center md:contents">
          <h1 className="mt-auto px-3 pb-2 text-3xl font-medium wrap-anywhere md:pb-4 md:text-start">
            {isPrivate ? "Private chat" : hello}
          </h1>
          {isPrivate && (
            <p className="px-3 pb-6 text-base text-muted-foreground">
              Not saved, and gone when you leave.
            </p>
          )}
        </div>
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
        className="mx-auto w-full max-w-composer px-2 pb-2 sm:px-0 md:mb-auto"
        onFocus={onWriting}
      >
        <Composer
          ref={composer}
          initialDraft={draft}
          onDraft={setStarted}
          model={model}
          onModelChange={setModel}
          isPrivate={isPrivate}
          tools={
            <Toggle
              variant="tool"
              aria-label="Private chat"
              pressed={isPrivate}
              onPressedChange={(next) => {
                const current = composer.current?.draft()
                carried = current && { ...current, model }
                void navigate({ to: next ? "/private" : "/" })
              }}
            >
              <PrivateChatIcon aria-hidden />
              Private
            </Toggle>
          }
          connecting={connecting}
          onSend={(text, files) => onSend(text, files, model)}
        />
      </div>
    </Page>
  )
}
