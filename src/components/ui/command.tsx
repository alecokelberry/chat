// Command: ui-sdk's command list with the sidebar's look. A long flat list renders only the rows in view (CommandWindow).
// Server results join through fuzzyThen and useAsyncOptions; CommandRow, CommandFieldEdit and CommandPreview add row menus, a stand-in field and a preview.
import { useEffect, useRef, useState, type ReactNode } from "react"
import type * as React from "react"
import { SearchIcon } from "lucide-react"
import { useAsyncOptions } from "@ui-sdk/react/async-options"
import {
  Command,
  CommandEmpty as CommandEmptyPrimitive,
  CommandGroup as CommandGroupPrimitive,
  CommandGroupLabel as CommandGroupLabelPrimitive,
  CommandInput as CommandInputPrimitive,
  CommandItem as CommandItemPrimitive,
  CommandItemText as CommandItemTextPrimitive,
  CommandList as CommandListPrimitive,
  CommandStatus as CommandStatusPrimitive,
  type CommandData,
  type CommandDataItem,
  type MatchSegment,
  type SearchFilter,
} from "@ui-sdk/react/command"
import {
  fuzzyScore,
  matchRanges,
  matchSegments,
} from "@ui-sdk/react/text-match"

import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

function CommandInput({
  className,
  hidden = false,
  caretHidden = false,
  hint,
  clear,
  action,
  ...props
}: React.ComponentProps<typeof CommandInputPrimitive> & {
  hidden?: boolean
  /** Hides the caret while a sheet slides in: iOS draws it where the field was. */
  caretHidden?: boolean
  hint?: ReactNode
  /** A button inside a phone's field that empties it; the caller shows it only with text. */
  clear?: ReactNode
  /** A button after the field, such as a sheet's close. */
  action?: ReactNode
}) {
  return (
    <div
      hidden={hidden}
      className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4 in-data-[presentation=sheet]:h-auto in-data-[presentation=sheet]:border-b-0 in-data-[presentation=sheet]:py-2"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 in-data-[presentation=sheet]:h-11 in-data-[presentation=sheet]:rounded-full in-data-[presentation=sheet]:border in-data-[presentation=sheet]:border-border-strong in-data-[presentation=sheet]:bg-popover/60 in-data-[presentation=sheet]:ps-3.5 in-data-[presentation=sheet]:pe-1 in-data-[presentation=sheet]:shadow-tooltip in-data-[presentation=sheet]:backdrop-blur-lg in-data-[presentation=sheet]:backdrop-saturate-150 in-data-[presentation=sheet]:focus-within:bg-popover in-data-[presentation=sheet]:reduced-transparency:bg-popover in-data-[presentation=sheet]:reduced-transparency:backdrop-filter-none">
        <SearchIcon
          aria-hidden
          className="hidden size-icon shrink-0 text-muted-foreground in-data-[presentation=sheet]:block"
        />
        <CommandInputPrimitive
          className={cn(
            "min-w-0 flex-1 bg-transparent field-text font-medium text-foreground outline-hidden placeholder:font-normal placeholder:text-muted-foreground",
            caretHidden && "caret-transparent",
            className
          )}
          {...props}
        />
        {clear}
      </div>
      {hint !== undefined && (
        <span
          aria-hidden
          className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground select-none pointer-coarse:hidden"
        >
          {hint}
        </span>
      )}
      {action}
    </div>
  )
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CommandListPrimitive>) {
  return (
    <CommandListPrimitive
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 empty:hidden",
        className
      )}
      {...props}
    />
  )
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandGroupPrimitive>) {
  return (
    <CommandGroupPrimitive
      className={cn("flex flex-col gap-px pb-1", className)}
      {...props}
    />
  )
}

function CommandGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof CommandGroupLabelPrimitive>) {
  return (
    <CommandGroupLabelPrimitive
      className={cn(
        "px-3 pt-2.5 pb-1 text-sm font-medium text-sidebar-muted select-none",
        className
      )}
      {...props}
    />
  )
}

function CommandItem({
  className,
  ...props
}: React.ComponentProps<typeof CommandItemPrimitive>) {
  return (
    <CommandItemPrimitive
      className={cn(
        "flex h-10 shrink-0 items-center gap-2.5 rounded-item px-3 text-base text-foreground outline-hidden select-none has-data-[slot=command-item-lines]:h-auto highlighted:bg-accent highlighted:text-foreground [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate [&>svg]:size-4.5 [&>svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

function CommandItemEnd({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-item-end"
      className={cn(
        "ms-3 flex-none! text-sm text-muted-foreground tabular-nums",
        className
      )}
      {...props}
    />
  )
}

function Segments({ segments }: { segments: readonly MatchSegment[] }) {
  return segments.map((segment, index) =>
    segment.match ? (
      <strong key={index} className="font-medium text-foreground">
        {segment.text}
      </strong>
    ) : (
      segment.text
    )
  )
}

function CommandItemText() {
  return (
    <CommandItemTextPrimitive dir="auto">
      {(text) => <Segments segments={text.segments} />}
    </CommandItemTextPrimitive>
  )
}

function CommandMatchText({ text, query }: { text: string; query: string }) {
  const segments = matchSegments(text, matchRanges(text, query, "fuzzy"))
  return (
    <span dir="auto">
      <Segments segments={segments} />
    </span>
  )
}

function CommandItemLines({
  label,
  line,
}: {
  label: string
  line: readonly MatchSegment[]
}) {
  return (
    <span data-slot="command-item-lines" className="flex flex-col py-2">
      <span dir="auto" className="truncate">
        {label}
      </span>
      <span dir="auto" className="truncate text-sm text-muted-foreground">
        <Segments segments={line} />
      </span>
    </span>
  )
}

function fuzzyThen(
  kept: readonly string[],
  first: ReadonlySet<string> = new Set()
): SearchFilter<string> {
  const at = new Map(kept.map((value, index) => [value, index]))
  return (item, query) => {
    const index = at.get(item.value)
    if (index !== undefined) return KEPT * (1 - index / (kept.length + 1))
    const score = fuzzyScore(item.label, query)
    return first.has(item.value) && score > 0 ? 1 + score : score
  }
}

const KEPT = 1e-6

declare module "react" {
  interface CSSProperties {
    "--window-height"?: string
    "--row-top"?: string
  }
}

const ROW = 41
const OVERSCAN = 8

function useCommandWindow() {
  const list = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ top: 0, height: 0 })
  useEffect(() => {
    const element = list.current
    if (element === null) return
    const update = () =>
      setView({ top: element.scrollTop, height: element.clientHeight })
    update()
    element.addEventListener("scroll", update, { passive: true })
    const resize = new ResizeObserver(update)
    resize.observe(element)
    return () => {
      element.removeEventListener("scroll", update)
      resize.disconnect()
    }
  }, [])
  const reveal = (index: number) => {
    const element = list.current
    if (element === null || index < 0) return
    const row = element.querySelector(`[aria-posinset="${index + 1}"]`)
    if (row !== null) return row.scrollIntoView({ block: "nearest" })
    const top = index * ROW
    const bottom = top + ROW + 2 * PAD
    if (top < element.scrollTop) element.scrollTop = top
    else if (bottom > element.scrollTop + element.clientHeight)
      element.scrollTop = bottom - element.clientHeight
  }
  return { list, view, reveal }
}

const PAD = 6

function CommandWindow<T extends { value: string }>({
  items,
  view,
  children,
}: {
  items: readonly T[]
  view: { top: number; height: number }
  children: (item: T, index: number) => ReactNode
}) {
  const start = Math.max(0, Math.floor(view.top / ROW) - OVERSCAN)
  const end = Math.min(
    items.length,
    Math.ceil((view.top + view.height) / ROW) + OVERSCAN
  )
  return (
    <div
      className="relative h-(--window-height)"
      style={{ "--window-height": `${items.length * ROW}px` }}
    >
      {items.slice(start, end).map((item, offset) => (
        <div
          key={item.value}
          className="absolute inset-x-0 top-(--row-top)"
          style={{
            "--row-top": `${(start + offset) * ROW}px`,
          }}
        >
          {children(item, start + offset)}
        </div>
      ))}
    </div>
  )
}

function CommandRow({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="command-row"
      className={cn("group/row relative [&>[role=option]]:pe-10", className)}
      {...props}
    />
  )
}

function CommandRowAction({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuTrigger>) {
  return (
    <DropdownMenuTrigger
      data-slot="command-row-action"
      tabIndex={-1}
      aria-hidden
      className={cn(
        "absolute end-2 top-2 flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 outline-hidden select-none group-hover/row:opacity-100 group-has-data-highlighted/row:opacity-100 after:absolute after:-inset-2 hover:bg-accent hover:text-foreground data-open:bg-accent data-open:text-foreground data-open:opacity-100 pointer-coarse:opacity-100 pointer-fine:after:hidden [&>svg]:size-3.5 [&>svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

/** Shift+F10 or the context-menu key in the field: opens the highlighted row's ⋯ menu (the button itself is out of the tab order and hidden from a listbox, which holds only options). */
function openRowActions(event: React.KeyboardEvent<HTMLInputElement>) {
  const highlighted = event.currentTarget.getAttribute("aria-activedescendant")
  const action = document
    .getElementById(highlighted ?? "")
    ?.closest("[data-slot=command-row]")
    ?.querySelector<HTMLElement>("button")
  if (action === null || action === undefined) return
  event.preventDefault()
  action.click()
}

function CommandFieldEdit({
  icon,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { icon: ReactNode }) {
  return (
    <div
      data-slot="command-field-edit"
      className={cn(
        "flex h-14 shrink-0 items-center gap-3 border-b border-border ps-4 pe-2 [&>svg]:size-icon [&>svg]:shrink-0 [&>svg]:text-muted-foreground",
        className
      )}
      {...props}
    >
      {icon}
      {children}
    </div>
  )
}

function CommandPreview({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="region"
      data-slot="command-preview"
      className={cn(
        "hidden min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain border-s border-border p-5 md:flex",
        className
      )}
      {...props}
    />
  )
}

function CommandStatus({
  className,
  ...props
}: React.ComponentProps<typeof CommandStatusPrimitive>) {
  return (
    <CommandStatusPrimitive
      className={cn(
        "shrink-0 px-4 py-2 text-sm text-muted-foreground empty:hidden",
        className
      )}
      {...props}
    />
  )
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandEmptyPrimitive>) {
  return (
    <CommandEmptyPrimitive
      className={cn(
        "px-4 py-6 text-center text-sm text-muted-foreground empty:hidden",
        className
      )}
      {...props}
    />
  )
}

export { createCommandController } from "@ui-sdk/react/command"
export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemEnd,
  CommandItemText,
  CommandItemLines,
  CommandList,
  CommandMatchText,
  CommandPreview,
  CommandRow,
  CommandRowAction,
  openRowActions,
  CommandFieldEdit,
  CommandStatus,
  CommandWindow,
  fuzzyScore,
  fuzzyThen,
  useAsyncOptions,
  useCommandWindow,
  type CommandData,
  type CommandDataItem,
  type MatchSegment,
}
