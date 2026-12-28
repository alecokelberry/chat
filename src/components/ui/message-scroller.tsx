// MessageScroller: the thread's scroller on ui-sdk's ScrollArea. It opens a saved chat at its last question (`anchor`), or at the turn marked data-message=`opensAt` when a link names one, and brings each new question to the top.
// The view holds it there while turns above it render, until you scroll; after that it keeps the turn at the top of the screen in place when the width changes or turns above it resize (Safari has no scroll anchoring). Content that scrolls under the header fades under a soft blur edge (gone at the top, where nothing is under it); Jump to latest is a round glass button at the end of the column.
import * as React from "react"
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollToEnd,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area"
import { ChevronDownIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

function MessageScroller({
  opensAt,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof ScrollAreaViewport>, "children"> & {
  opensAt?: string
  children: React.ReactNode
}) {
  const viewport = React.useRef<HTMLDivElement>(null)
  const content = React.useRef<HTMLDivElement>(null)
  const spacer = React.useRef<HTMLDivElement>(null)
  const letGo = useAnchors(viewport, content, spacer, opensAt)

  return (
    <ScrollArea
      className={cn("group/scroller relative flex min-h-0 flex-col", className)}
    >
      <ScrollAreaViewport
        ref={viewport}
        className="size-full min-h-0 scrollbar-gutter-stable overflow-y-auto overscroll-contain outline-hidden"
        {...props}
      >
        <ScrollAreaContent
          ref={content}
          className="mx-auto flex h-max min-h-full w-full max-w-composer flex-col gap-6 px-2 pt-header-content pb-6 sm:px-6"
        >
          {children}
          <div ref={spacer} aria-hidden className="-mt-6 shrink-0" />
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 z-1 h-header-edge bg-linear-to-b from-background/80 to-transparent mask-t-from-85% mask-b-from-50% opacity-100 backdrop-blur-md transition-opacity duration-menu group-data-at-y-start/scroller:opacity-0 forced-colors:border-b forced-colors:mask-none reduced-transparency:bg-background reduced-transparency:backdrop-filter-none"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto flex w-full max-w-composer justify-end px-2 sm:px-6">
        <ScrollAreaScrollToEnd
          aria-label="Jump to latest"
          onClick={letGo}
          className={buttonVariants({
            variant: "glass",
            size: "glass",
            className:
              "pointer-events-none opacity-0 transition-[opacity,translate,scale] duration-menu ease-decelerate data-visible:pointer-events-auto data-visible:opacity-100 motion-safe:translate-y-full motion-safe:scale-95 motion-safe:data-visible:translate-y-0 motion-safe:data-visible:scale-100",
          })}
        >
          <ChevronDownIcon />
        </ScrollAreaScrollToEnd>
      </div>
    </ScrollArea>
  )
}

function useAnchors(
  viewport: React.RefObject<HTMLDivElement | null>,
  content: React.RefObject<HTMLDivElement | null>,
  spacer: React.RefObject<HTMLDivElement | null>,
  opensAt: string | undefined
) {
  const lastAnchor = React.useRef<Element | null>(null)
  const holding = React.useRef(true)
  const lastQuestion = React.useRef<Element | null>(null)
  const target = React.useRef(opensAt)
  // Kept: the compiler skips useAnchors (it mutates a ref's value).
  const letGo = React.useCallback(() => {
    holding.current = false
  }, [])

  React.useLayoutEffect(() => {
    const view = viewport.current
    const body = content.current
    const pad = spacer.current
    if (!view || !body || !pad) return

    const topOf = (anchor: HTMLElement) =>
      anchor.offsetTop - parseFloat(getComputedStyle(body).paddingTop)

    // The turn at the top of the view and its offset, taken at each scroll, so a resize can put it back.
    let keep: { turn: Element; offset: number } | null = null
    const remember = () => {
      const top = view.getBoundingClientRect().top
      for (const turn of body.children) {
        if (turn === pad) break
        const rect = turn.getBoundingClientRect()
        if (rect.bottom > top) {
          keep = { turn, offset: rect.top - top }
          return
        }
      }
      keep = null
    }
    const holdTurn = () => {
      if (keep?.turn.isConnected !== true) return remember()
      const now =
        keep.turn.getBoundingClientRect().top - view.getBoundingClientRect().top
      if (Math.abs(now - keep.offset) > 0.5)
        view.scrollTo({
          top: view.scrollTop + now - keep.offset,
          behavior: "instant",
        })
    }

    const placeLastQuestion = () => {
      const anchors = body.querySelectorAll<HTMLElement>("[data-anchor]")
      const last = anchors[anchors.length - 1]
      // The linked turn is the place until a newer question arrives.
      if (lastQuestion.current && last !== lastQuestion.current)
        target.current = undefined
      lastQuestion.current = last ?? null
      const linked =
        target.current === undefined
          ? null
          : body.querySelector<HTMLElement>(
              `[data-message="${CSS.escape(target.current)}"]`
            )
      const anchor = linked ?? last
      if (!anchor) return
      const without = body.scrollHeight - pad.offsetHeight
      pad.style.height = `${Math.max(0, topOf(anchor) + view.clientHeight - without)}px`
      if (anchor !== lastAnchor.current) holding.current = true
      lastAnchor.current = anchor
      if (holding.current)
        view.scrollTo({ top: topOf(anchor), behavior: "instant" })
      else holdTurn()
    }

    placeLastQuestion()
    remember()
    view.addEventListener("scroll", remember, { passive: true })
    const observer = new ResizeObserver(placeLastQuestion)
    observer.observe(view)
    observer.observe(body)
    const mutations = new MutationObserver(placeLastQuestion)
    mutations.observe(body, { childList: true })
    const events = ["wheel", "touchmove", "keydown", "pointerdown"]
    for (const type of events)
      view.addEventListener(type, letGo, { passive: true })
    return () => {
      observer.disconnect()
      mutations.disconnect()
      view.removeEventListener("scroll", remember)
      for (const type of events) view.removeEventListener(type, letGo)
    }
  }, [viewport, content, spacer, letGo])
  return letGo
}

function MessageScrollerItem({
  anchor = false,
  className,
  ...props
}: React.ComponentProps<"div"> & { anchor?: boolean }) {
  return (
    <div
      data-anchor={anchor || undefined}
      className={cn(
        "-mx-2 flex min-w-0 shrink-0 flex-col px-2 offscreen-turn",
        className
      )}
      {...props}
    />
  )
}

export { MessageScroller, MessageScrollerItem }
