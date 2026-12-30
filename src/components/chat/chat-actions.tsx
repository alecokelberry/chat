// A chat's actions menu (Pin, Rename, Open in new tab, Delete) and RenameField, shared by the sidebar, Search and the header.
// Open in new tab is left out of the installed Home Screen app, where it opens Safari with separate cookies.
import { useEffect, useRef, type RefObject } from "react"
import { Link } from "@tanstack/react-router"
import {
  CircleCheckIcon,
  ExternalLinkIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
} from "lucide-react"

import { useChatList, type ChatRef } from "@/components/chat/chat-list"
import { EditActions } from "@/components/ui/edit-actions"
import { Input } from "@/components/ui/input"
import {
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { TITLE_MAX } from "@/lib/chat/list"
import { useStandalone } from "@/lib/media"

export function ChatMenuContent({
  chat,
  onRename,
  onPin,
  onSelectChats,
  align = "end",
  deletedFocus = () => document.getElementById("main"),
  container,
  className,
  alignOffset,
}: {
  chat: ChatRef
  onRename: () => void
  onPin?: () => void
  /** Given only in the phone drawer: adds "Select", which starts selecting chats with this one ticked. */
  onSelectChats?: () => void
  align?: "start" | "center" | "end"
  deletedFocus?: () => HTMLElement | null
  container?: Element | null
  className?: string
  alignOffset?: number
}) {
  const list = useChatList()
  const deleting = useRef(false)
  return (
    <DropdownMenuContent
      align={align}
      alignOffset={alignOffset}
      side="bottom"
      className={className}
      finalFocus={() => (deleting.current ? deletedFocus() : null)}
      container={container}
    >
      <DropdownMenuGroup>
        <DropdownMenuItem
          onSelect={() => {
            onPin?.()
            list.pin(chat, !chat.pinned)
          }}
        >
          {chat.pinned ? <PinOffIcon aria-hidden /> : <PinIcon aria-hidden />}
          {chat.pinned ? "Unpin" : "Pin"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onRename}>
          <PencilIcon aria-hidden />
          Rename
        </DropdownMenuItem>
        {onSelectChats && (
          <DropdownMenuItem onSelect={onSelectChats}>
            <CircleCheckIcon aria-hidden />
            Select
          </DropdownMenuItem>
        )}
      </DropdownMenuGroup>
      <OpenInNewTab id={chat.id} />
      <DropdownMenuSeparator />
      <DropdownMenuItem
        destructive
        data-agent-confirm="Delete this chat"
        onSelect={() => {
          deleting.current = true
          list.delete(chat)
        }}
      >
        <Trash2Icon aria-hidden />
        Delete
      </DropdownMenuItem>
    </DropdownMenuContent>
  )
}

export function RenameField({
  chat,
  onClose,
  returnFocus,
}: {
  chat: ChatRef
  onClose: () => void
  returnFocus: RefObject<HTMLElement | null>
}) {
  const { rename } = useChatList()
  const field = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  const finish = (value: string | null) => {
    if (done.current) return
    done.current = true
    const focused = document.activeElement === field.current
    onClose()
    if (value !== null) rename(chat, value)
    if (focused) requestAnimationFrame(() => returnFocus.current?.focus())
  }
  // ✕ and ✓ end the edit a moment after the click: closing at once removes the focused field while the finger is still lifting, and iOS can drop the touch's pointerup (the next press then isn't primary, so a long-press opens the chat).
  const later = (value: string | null) => {
    window.setTimeout(() => finish(value), 120)
  }
  useEffect(() => {
    const input = field.current
    if (input === null) return
    const coarse = matchMedia("(pointer: coarse)").matches
    if (coarse) {
      // With the whole title selected, iOS holds back the end of a touch on ✕ or ✓ until the next tap, so on touch the caret goes to the end. It is set before focus: moving a caret in a focused field makes iOS scroll to it, and a caret off the start of a long title pans the drawer.
      input.setSelectionRange(input.value.length, input.value.length)
      input.focus({ preventScroll: true })
    } else {
      input.focus()
      input.select()
    }
    input.scrollLeft = coarse ? input.scrollWidth : 0
    if (!coarse) return
    // The keyboard shortens the drawer a little after focus, and a row in its lower half would sit under it: keep the row on screen as the viewport settles.
    const row =
      input.closest<HTMLElement>("[data-slot=sidebar-row-edit]") ?? input
    const visual = window.visualViewport
    const keep = () => keepInView(row)
    keep()
    visual?.addEventListener("resize", keep)
    return () => visual?.removeEventListener("resize", keep)
  }, [])
  return (
    <>
      <Input
        ref={field}
        aria-label="Chat title"
        dir="auto"
        enterKeyHint="done"
        defaultValue={chat.title ?? ""}
        maxLength={TITLE_MAX}
        onBlur={(event) => finish(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") finish(event.currentTarget.value)
          if (event.key === "Escape") {
            event.stopPropagation()
            finish(null)
          }
        }}
      />
      <EditActions
        onCancel={() => later(null)}
        onSave={() => later(field.current?.value ?? null)}
      />
    </>
  )
}

const FADE = 56

/** Scrolls the nearest scrolling ancestor of `el` just far enough to show all of it above the list's bottom fade (3.5rem, fade-size-long), where text would look faded. */
function keepInView(el: HTMLElement) {
  let scroller = el.parentElement
  while (
    scroller !== null &&
    !(
      scroller.scrollHeight > scroller.clientHeight &&
      /auto|scroll/.test(getComputedStyle(scroller).overflowY)
    )
  )
    scroller = scroller.parentElement
  if (scroller === null) return
  const row = el.getBoundingClientRect()
  const view = scroller.getBoundingClientRect()
  const limit = view.bottom - FADE - 8
  if (row.bottom > limit) scroller.scrollTop += row.bottom - limit
  else if (row.top < view.top) scroller.scrollTop -= view.top - row.top + 8
}

function OpenInNewTab({ id }: { id: string }) {
  if (useStandalone() === true) return null
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        render={
          <Link to="/c/$id" params={{ id }} target="_blank" rel="noopener" />
        }
      >
        <ExternalLinkIcon aria-hidden />
        Open in new tab
      </DropdownMenuItem>
    </>
  )
}
