// Input: ui-sdk's text field at 16px on touch screens so iOS never zooms on focus. Bare by default; `box` is a hairline field for forms.
import type * as React from "react"
import { Input as InputPrimitive } from "@ui-sdk/react/input"

import { fieldBox } from "@/components/ui/field-box"
import { cn } from "@/lib/utils"

const variants = {
  bare: "h-6",
  box: `${fieldBox} px-3`,
}

function Input({
  className,
  variant = "bare",
  ...props
}: React.ComponentProps<typeof InputPrimitive> & {
  variant?: keyof typeof variants
}) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        "w-full min-w-0 flex-1 bg-transparent field-text text-foreground outline-hidden selection:bg-secondary-active placeholder:text-muted-foreground",
        variants[variant],
        className
      )}
      {...props}
    />
  )
}

export { Input }
