// Toggle group: ui-sdk's toggle group, from shadcn's registry restyled as the Library's view switch. Give the group and each item an accessible name.
import type * as React from "react"
import { ToggleGroup as ToggleGroupPrimitive } from "@ui-sdk/react/toggle"

import { Toggle } from "@/components/ui/toggle"
import { cn } from "@/lib/utils"

function ToggleGroup<T extends string>({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive<T>>) {
  return (
    <ToggleGroupPrimitive<T>
      data-slot="toggle-group"
      className={cn(
        "flex h-9 shrink-0 items-center gap-0.5 rounded-lg border border-border p-0.5",
        className
      )}
      {...props}
    />
  )
}

function ToggleGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof Toggle>) {
  return (
    <Toggle
      data-slot="toggle-group-item"
      className={cn("shrink-0", className)}
      {...props}
    />
  )
}

export { ToggleGroup, ToggleGroupItem }
