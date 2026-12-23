// HeaderTitle: the open chat's title as a raised pill; Rename swaps it for HeaderTitleEdit, the same pill holding the field and its ✕ ✓.
import type * as React from "react"

import { InputGroup } from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

const pill =
  "flex h-10 max-w-full min-w-0 items-center rounded-full bg-popover/94 px-3 text-sm font-normal text-popover-foreground shadow-tooltip"

function HeaderTitle({
  className,
  children,
  ...props
}: React.ComponentProps<"h1">) {
  return (
    <h1
      data-slot="header-title"
      dir="auto"
      className={cn(pill, className)}
      {...props}
    >
      <span className="truncate">{children}</span>
    </h1>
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

export { HeaderTitle, HeaderTitleEdit }
