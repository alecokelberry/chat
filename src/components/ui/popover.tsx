// Popover: ui-sdk's popover from shadcn's registry, with our look. A panel by its trigger, a sheet from the bottom on a phone (presentation "auto", DESIGN.md › Phones).
// Motion is popup-motion, not the registry's animate-in/out (DESIGN.md › Motion): a sheet moves only by ui-sdk's own translate.
import * as React from "react"
import {
  PopoverContent as PopoverContentPrimitive,
  Popover as PopoverPrimitive,
  PopoverTitle as PopoverTitlePrimitive,
  PopoverTrigger as PopoverTriggerPrimitive,
} from "@ui-sdk/react/popover"

import { cn } from "@/lib/utils"

function Popover(props: React.ComponentProps<typeof PopoverPrimitive>) {
  return <PopoverPrimitive presentation="auto" {...props} />
}

function PopoverTrigger(
  props: React.ComponentProps<typeof PopoverTriggerPrimitive>
) {
  return <PopoverTriggerPrimitive {...props} />
}

function PopoverContent({
  className,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof PopoverContentPrimitive>) {
  return (
    <PopoverContentPrimitive
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      className={cn(
        "flex flex-col gap-3 border border-border-strong bg-popover p-3 text-popover-foreground outline-hidden",
        "data-[presentation=popover]:w-72 data-[presentation=popover]:popup-motion data-[presentation=popover]:rounded-overlay data-[presentation=popover]:shadow-popover",
        "data-[presentation=sheet]:sheet-handle data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-overlay data-[presentation=sheet]:border-b-0 data-[presentation=sheet]:px-4 data-[presentation=sheet]:pt-2 data-[presentation=sheet]:safe-area-bottom data-[presentation=sheet]:sheet-bleed",
        className
      )}
      {...props}
    />
  )
}

function PopoverTitle({
  className,
  ...props
}: React.ComponentProps<typeof PopoverTitlePrimitive>) {
  return (
    <PopoverTitlePrimitive
      className={cn("text-sm font-medium text-foreground", className)}
      {...props}
    />
  )
}

export { Popover, PopoverContent, PopoverTitle, PopoverTrigger }
