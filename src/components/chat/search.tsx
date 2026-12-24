// Search: ⌘K or a search icon opens ui-sdk's Command in a Dialog (a sheet on a phone) through one controller; Chats and Files (the old Library) are its two sides.
// The dialog and list (search-chats.tsx) load when Search is about to open.
// Letters typed between asking for Search and its field taking focus would land on the page, so they're held for the field.
import { useRef, useSyncExternalStore, type ComponentProps } from "react"

import {
  createDialogController,
  useDialogShortcut,
  type DialogController,
} from "@/components/ui/dialog"
import type { FilesSeed } from "@/components/library/library-files"
import type { ActionTools } from "@/components/chat/search-actions"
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

export function openSearch(controller: DialogController) {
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

export function SearchDialog({
  controller,
  onPick,
  tools,
  seed,
  onSeedUsed,
}: {
  controller: DialogController
  onPick?: () => void
  tools: ActionTools
  seed?: FilesSeed
  onSeedUsed?: () => void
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
        seed={seed}
        onSeedUsed={onSeedUsed}
        takeTyping={takeTyping}
      />
    )
  )
}
