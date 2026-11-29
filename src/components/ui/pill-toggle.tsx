// PillToggle: ui-sdk's toggle button drawn as Grok's header pill. Its name stays the same pressed or not, as ui-sdk asks.
// Its own file, so a new chat's first load doesn't carry the Library's toggle group.
import type * as React from "react"
import { Toggle as TogglePrimitive } from "@ui-sdk/react/toggle"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

function PillToggle({
  className,
  ...props
}: React.ComponentProps<typeof TogglePrimitive>) {
  return (
    <TogglePrimitive
      data-slot="pill-toggle"
      className={cn(
        buttonVariants({ variant: "ghost", size: "sm" }),
        "gap-1.5 px-3 text-base font-normal data-pressed:bg-secondary data-pressed:text-foreground data-pressed:hover:bg-secondary-hover [&_svg:not([class*='size-'])]:size-4.5",
        className
      )}
      {...props}
    />
  )
}

export { PillToggle }
