// SelectionHeader: the phone drawer's top while selecting several chats, portaled over the drawer's top spacer (src/components/chat/chat-sidebar.tsx), so the list below never moves.
import { CheckIcon, EllipsisIcon } from "lucide-react"
import { createPortal } from "react-dom"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export type Selection = {
  /** Where the header goes while selecting (in the drawer's top, over the spacer). */
  slot: HTMLElement | null
  selected: ReadonlySet<string> | null
  onChange: (next: ReadonlySet<string> | null) => void
}

/** The drawer's top in selection mode: "N selected" (announced as it changes), a round ⋯ (Select all ticks the rows on screen, Deselect all) and a round ✓ that leaves selection. It is portaled over the spacer above the list, so the list doesn't move, and is nothing when not selecting. */
export function SelectionHeader({
  selection,
  count,
  onScreen,
}: {
  selection: Selection | undefined
  count: number
  onScreen: string[]
}) {
  if (selection === undefined || selection.selected === null) return null
  const { onChange, slot } = selection
  if (slot === null) return null
  return createPortal(
    <div className="flex h-sidebar-header items-center gap-2 bg-background px-2.5">
      <div
        role="status"
        className="ms-1 min-w-0 flex-1 truncate ps-3 text-row font-medium text-foreground"
      >
        {count} selected
      </div>
      <DropdownMenu presentation="popover">
        <DropdownMenuTrigger
          render={
            <Button
              variant="glass"
              size="glass"
              aria-label="Selection options"
            />
          }
        >
          <EllipsisIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-52">
          <DropdownMenuItem
            className="min-h-11"
            onSelect={() => onChange(new Set(onScreen))}
          >
            Select all
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11"
            onSelect={() => onChange(new Set())}
          >
            Deselect all
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="glass"
        size="glass"
        aria-label="Done"
        onClick={() => onChange(null)}
      >
        <CheckIcon aria-hidden />
      </Button>
    </div>,
    slot
  )
}
