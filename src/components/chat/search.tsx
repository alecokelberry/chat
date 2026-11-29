// Search: ⌘K or a search icon opens ui-sdk's Command in a Dialog (a sheet on a phone) through one controller.
// The dialog and list (search-chats.tsx) load when Search is about to open.
import { useRef, useSyncExternalStore, type ComponentProps } from "react"

import {
  createDialogController,
  useDialogShortcut,
  type DialogController,
} from "@/components/ui/dialog"
import type { ActionTools } from "@/components/chat/search-chats"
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

const openSearch = (controller: DialogController) =>
  void loadList().then(() => controller.open())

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
}: {
  controller: DialogController
  onPick?: () => void
  tools: ActionTools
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
      />
    )
  )
}
