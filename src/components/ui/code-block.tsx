// CodeBlock: shadcn's code-block shell (registry ui-sdk-luma), cut to the two parts a reply uses and restyled to DESIGN.md. Streamdown's code override (chat/code-block.tsx) draws the header and highlighted body inside it; Actions floats the toolbar over the header's end.
import type * as React from "react"

import { cn } from "@/lib/utils"

function CodeBlock({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="code-block"
      dir="ltr"
      className={cn(
        "group/code-block relative mt-(--typeset-flow) flex w-full min-w-0 flex-col overflow-hidden rounded-xl bg-popover text-foreground ring-1 ring-border-strong [&_[data-streamdown=code-block-body]:focus-visible]:ring-2 [&_[data-streamdown=code-block-body]:focus-visible]:ring-ring [&_[data-streamdown=code-block-body]:focus-visible]:outline-hidden",
        className
      )}
      {...props}
    />
  )
}

function CodeBlockActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="code-block-actions"
      className={cn(
        "absolute end-1.5 top-1 z-10 flex items-center gap-1",
        className
      )}
      {...props}
    />
  )
}

export { CodeBlock, CodeBlockActions }
