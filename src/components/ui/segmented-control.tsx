// SegmentedControl: ui-sdk's segmented control as a pill of equal choices, with the checked one raised on a sliding indicator.
import type * as React from "react"
import {
  SegmentedControl as SegmentedControlPrimitive,
  SegmentedControlIndicator,
  SegmentedControlItem as SegmentedControlItemPrimitive,
} from "@ui-sdk/react/segmented-control"

import { cn } from "@/lib/utils"

function SegmentedControl<T extends string = string>({
  className,
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof SegmentedControlPrimitive<T>>,
  "children"
> & {
  children?: React.ReactNode
}) {
  return (
    <SegmentedControlPrimitive<T>
      className={cn(
        "relative grid auto-cols-fr grid-flow-col rounded-full bg-secondary p-0.5",
        className
      )}
      {...props}
    >
      <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-full border border-border bg-popover dark:border-border-strong dark:bg-secondary-active" />
      {children}
    </SegmentedControlPrimitive>
  )
}

function SegmentedControlItem({
  className,
  ...props
}: React.ComponentProps<typeof SegmentedControlItemPrimitive>) {
  return (
    <SegmentedControlItemPrimitive
      className={cn(
        "relative z-10 flex h-8 press items-center justify-center rounded-full px-4 text-sm font-medium text-muted-foreground outline-hidden select-none focus-visible:ring-2 focus-visible:ring-ring data-checked:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export { SegmentedControl, SegmentedControlItem }
