// Checkbox: ui-sdk's checkbox, from shadcn's registry, round for the phone drawer's selection mode (a row's tick). A <label> around it names it and takes the tap.
import type * as React from "react"
import {
  CheckboxIndicator,
  Checkbox as CheckboxPrimitive,
} from "@ui-sdk/react/checkbox"
import { CheckIcon } from "lucide-react"

import { cn } from "@/lib/utils"

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive>) {
  return (
    <CheckboxPrimitive
      className={cn(
        "relative flex size-6 shrink-0 items-center justify-center rounded-full border border-border-strong bg-transparent text-primary-foreground outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 data-checked:border-primary data-checked:bg-primary",
        className
      )}
      {...props}
    >
      <CheckboxIndicator className="grid place-content-center text-current">
        <CheckIcon aria-hidden className="size-4" />
      </CheckboxIndicator>
    </CheckboxPrimitive>
  )
}

export { Checkbox }
