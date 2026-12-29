// Toggle: ui-sdk's toggle button, from shadcn's registry (cva variants) restyled to our look. `default` is a small icon toggle for a toggle group; `tool` is a labelled toggle in the composer's tool row (Private); `round` is the phone header's round glass button (Private), pressed in the accent; `pill` is Grok's glass header pill, whose name stays the same pressed or not, as ui-sdk asks.
import type * as React from "react"
import { Toggle as TogglePrimitive } from "@ui-sdk/react/toggle"
import { cva, type VariantProps } from "class-variance-authority"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const toggleVariants = cva(
  "data-pressed:bg-secondary data-pressed:text-foreground",
  {
    variants: {
      variant: {
        default:
          "flex size-7 press items-center justify-center rounded-md text-muted-foreground outline-hidden select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
        tool: "flex h-8 press items-center gap-1.5 rounded-full px-2.5 text-sm text-muted-foreground outline-hidden select-none hover:bg-secondary-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:hover:bg-primary-hover [&_svg]:size-4",
        round: `${buttonVariants({ variant: "glass", size: "glass" })} data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:hover:bg-primary-hover`,
        pill: `${buttonVariants({ variant: "glass" })} gap-1.5 px-4 text-base font-normal [&_svg:not([class*='size-'])]:size-4.5`,
      },
    },
    defaultVariants: { variant: "default" },
  }
)

function Toggle({
  className,
  variant,
  ...props
}: React.ComponentProps<typeof TogglePrimitive> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(toggleVariants({ variant, className }))}
      {...props}
    />
  )
}

export { Toggle }
