// NumberInput: ui-sdk's number input as a hairline field, at 16px on touch screens so iOS never zooms on focus. It opens a phone's number keyboard (decimal when the step or format has cents). No step buttons: a typed amount needs none.
import type * as React from "react"
import {
  NumberInput as NumberInputPrimitive,
  NumberInputControl,
  NumberInputGroup,
} from "@ui-sdk/react/number-input"

import { cn } from "@/lib/utils"

function NumberInput({
  className,
  ...props
}: Omit<React.ComponentProps<typeof NumberInputPrimitive>, "children">) {
  return (
    <NumberInputPrimitive className={cn("flex", className)} {...props}>
      <NumberInputGroup className="flex h-10 w-full items-center rounded-item border border-border-strong px-3 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring">
        <NumberInputControl className="w-full min-w-0 bg-transparent field-text text-foreground tabular-nums outline-hidden selection:bg-secondary-active placeholder:text-muted-foreground" />
      </NumberInputGroup>
    </NumberInputPrimitive>
  )
}

export { NumberInput }
