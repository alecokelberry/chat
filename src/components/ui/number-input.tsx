// NumberInput: ui-sdk's number input as a hairline field, at 16px on touch screens so iOS never zooms on focus. It opens a phone's number keyboard (decimal when the step or format has cents). No step buttons: a typed amount needs none.
import type * as React from "react"
import {
  NumberInput as NumberInputPrimitive,
  NumberInputControl,
  NumberInputGroup,
} from "@ui-sdk/react/number-input"

import { fieldGroupBox } from "@/components/ui/field-box"
import { cn } from "@/lib/utils"

function NumberInput({
  className,
  placeholder,
  ...props
}: Omit<React.ComponentProps<typeof NumberInputPrimitive>, "children"> & {
  placeholder?: string
}) {
  return (
    <NumberInputPrimitive className={cn("flex", className)} {...props}>
      <NumberInputGroup
        className={cn("flex w-full items-center px-3", fieldGroupBox)}
      >
        <NumberInputControl
          placeholder={placeholder}
          className="w-full min-w-0 bg-transparent field-text text-foreground tabular-nums outline-hidden selection:bg-secondary-active placeholder:text-muted-foreground"
        />
      </NumberInputGroup>
    </NumberInputPrimitive>
  )
}

export { NumberInput }
