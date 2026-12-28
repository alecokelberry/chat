// Textarea: ui-sdk's textarea with the design system's look, at 16px on touch screens so iOS never zooms on focus.
// Variants: the composer's `default`, `inline` for editing in place, and a hairline `box`.
import type * as React from "react"
import { Textarea as TextareaPrimitive } from "@ui-sdk/react/textarea"

import { cn } from "@/lib/utils"

// The composer's text sits 21px inside its outline (border, 12px padding, 8px); from 640px up the reply's text is 24px inside it, so 11px of padding (sm:px-2.75) puts both on one line.
const variants = {
  default: "max-h-draft min-h-8 px-2 py-1 sm:px-2.75",
  inline: "block max-h-draft-inline min-h-6",
  box: "block max-h-draft-inline min-h-28 rounded-item border border-border-strong px-3 py-2 outline-hidden focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring",
}

function Textarea({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TextareaPrimitive> & {
  variant?: keyof typeof variants
}) {
  return (
    <TextareaPrimitive
      data-slot="textarea"
      className={cn(
        "w-full resize-none overscroll-contain bg-transparent field-text text-foreground outline-hidden placeholder:text-muted-foreground",
        variants[variant],
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
