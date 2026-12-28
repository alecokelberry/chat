// HeaderTitle: the open chat's title as plain text on the page, with an optional line under it; HeaderTitleTrigger is the same text as the chat's menu button, with a chevron. Rename swaps it for HeaderTitleEdit, a pill holding the field and its ✕ ✓.
import type * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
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

/** The title as a menu button with a chevron: pass it to a DropdownMenuTrigger's `render`, inside a HeaderTitle. */
function HeaderTitleButton({
  children,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "children"> & {
  children?: React.ReactNode
}) {
  return (
    <Button
      variant="ghost"
      size="none"
      className={cn(
        text,
        "pointer-events-auto min-h-10 gap-1 px-2 hover:text-foreground",
        className
      )}
      {...props}
    >
      <span className="truncate">{children}</span>
      <ChevronDownIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </Button>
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

export { HeaderTitle, HeaderTitleButton, HeaderTitleEdit }
