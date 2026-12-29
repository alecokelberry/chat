// Search: ⌘K or a search icon opens ui-sdk's Command in a Dialog (a sheet on a phone) through one controller, over the chats.
// The dialog and list (search-chats.tsx) load when Search is about to open.
// Letters typed between asking for Search and its field taking focus would land on the page, so they're held for the field.
import { useRef, useSyncExternalStore, type ComponentProps } from "react"

import {
  createDialogController,
  useDialogShortcut,
  type DialogController,
} from "@/components/ui/dialog"
import type { PanelTools } from "@/components/chat/search-actions"
import { SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { SidebarSearchTrigger } from "@/components/ui/sidebar"

const SEARCH_SHORTCUT = "mod+k"

type List = typeof import("@/components/chat/search-chats")

let list: List | undefined
let loading: Promise<List> | undefined
const listeners = new Set<() => void>()

function loadList(): Promise<List> {
  loading ??= import("@/components/chat/search-chats").then((loaded) => {
    list = loaded
    listeners.forEach((listener) => listener())
    return loaded
  })
  return loading
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const createSearchController = (): DialogController =>
  createDialogController()

let held: string | undefined

function holdTyping(event: KeyboardEvent) {
  if (held === undefined || event.isComposing) return
  if (event.metaKey || event.ctrlKey || event.altKey) return
  if (event.key.length === 1) held += event.key
  else if (event.key === "Backspace") held = held.slice(0, -1)
  else return
  event.preventDefault()
  event.stopImmediatePropagation()
}

/** Ends holding typed letters and returns them; the field calls it as it takes focus. */
function takeTyping() {
  window.removeEventListener("keydown", holdTyping, true)
  const text = held ?? ""
  held = undefined
  return text
}

function openSearch(controller: DialogController) {
  if (held === undefined && !controller.isOpen()) {
    held = ""
    window.addEventListener("keydown", holdTyping, true)
  }
  loadList().then(
    () => void controller.open(),
    () => void takeTyping()
  )
}

export function SearchButton({
  controller,
  onClick,
  ...props
}: Omit<
  ComponentProps<typeof SidebarSearchTrigger>,
  "shortcut" | "onIntent" | "onOpen"
> & { controller: DialogController; onClick?: () => void }) {
  return (
    <SidebarSearchTrigger
      shortcut={SEARCH_SHORTCUT}
      onIntent={() => void loadList()}
      onOpen={() => {
        onClick?.()
        openSearch(controller)
      }}
      {...props}
    />
  )
}

/** The phone drawer's Search: a glass field-shaped button (not a text field, so no keyboard opens) that opens the Search screen. */
export function SearchField({
  controller,
  onClick,
}: {
  controller: DialogController
  onClick?: () => void
}) {
  return (
    <Button
      data-slot="search-field"
      variant="field"
      size="field"
      aria-label="Search"
      aria-haspopup="dialog"
      onPointerDown={() => void loadList()}
      onClick={() => {
        onClick?.()
        openSearch(controller)
      }}
    >
      <SearchIcon aria-hidden />
      <span>Search</span>
    </Button>
  )
}

export function SearchDialog({
  controller,
  onPick,
  tools,
}: {
  controller: DialogController
  onPick?: () => void
  tools: PanelTools
}) {
  const content = useRef<HTMLDivElement>(null)
  useDialogShortcut(controller, SEARCH_SHORTCUT, content, "Search", () =>
    openSearch(controller)
  )
  const loaded = useSyncExternalStore(
    subscribe,
    () => list,
    () => undefined
  )
  return (
    loaded !== undefined && (
      <loaded.SearchPanel
        controller={controller}
        content={content}
        onPick={onPick}
        tools={tools}
        takeTyping={takeTyping}
      />
    )
  )
}
