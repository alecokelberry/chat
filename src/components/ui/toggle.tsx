// Toggle: ui-sdk's toggle button, from shadcn's registry (cva variants) restyled to our look. `default` is a small icon toggle for a toggle group; `pill` is Grok's header pill, whose name stays the same pressed or not, as ui-sdk asks.
import type * as React from "react"
import { Toggle as TogglePrimitive, ToggleIcon } from "@ui-sdk/react/toggle"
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
        pill: `${buttonVariants({ variant: "ghost", size: "sm" })} gap-1.5 px-3 text-base font-normal data-pressed:hover:bg-secondary-hover [&_svg:not([class*='size-'])]:size-4.5`,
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

export { Toggle, ToggleIcon }
