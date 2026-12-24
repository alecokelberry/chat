// HeaderTitle: the open chat's title as plain text on the page, with an optional line under it; HeaderTitleTrigger is the same text as the chat's menu button, with a chevron. Rename swaps it for HeaderTitleEdit, a pill holding the field and its ✕ ✓.
import type * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { InputGroup } from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

const pill =
  "flex h-10 max-w-full min-w-0 items-center rounded-full bg-popover/94 px-3 text-sm font-normal text-popover-foreground shadow-tooltip"

const text = "min-w-0 max-w-full text-base font-medium text-foreground"

function HeaderTitle({
  className,
  children,
  note,
  ...props
}: React.ComponentProps<"h1"> & { note?: string }) {
  return (
    <div className="flex max-w-full min-w-0 flex-col items-center">
      <h1
        data-slot="header-title"
        dir="auto"
        className={cn(text, "pointer-events-auto flex", className)}
        {...props}
      >
        {children}
      </h1>
      {note !== undefined && (
        <p className="max-w-full truncate text-xs text-muted-foreground">
          {note}
        </p>
      )}
    </div>
  )
}

/** The title text, truncated where the bar runs out. */
function HeaderTitleText({ children }: { children: React.ReactNode }) {
  return <span className="truncate">{children}</span>
}

/** The title as a menu button with a chevron: pass it to a DropdownMenuTrigger's `render`, inside a HeaderTitle. */
function HeaderTitleButton({
  children,
  className,
  ...props
}: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        text,
        "pointer-events-auto flex min-h-10 press items-center gap-1 rounded-full px-2 outline-hidden hover:bg-secondary-hover focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
      {...props}
    >
      <HeaderTitleText>{children}</HeaderTitleText>
      <ChevronDownIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </button>
  )
}

function HeaderTitleEdit({
  className,
  ...props
}: React.ComponentProps<typeof InputGroup>) {
  return (
    <InputGroup
      data-slot="header-title-edit"
      className={cn(
        pill,
        "pointer-events-auto w-80 gap-2 pe-2 [&>[data-slot=input]]:text-center",
        className
      )}
      {...props}
    />
  )
}

export { HeaderTitle, HeaderTitleButton, HeaderTitleEdit, HeaderTitleText }
