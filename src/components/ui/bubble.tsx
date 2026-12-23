// Bubble: shadcn's bubble, cut to the one variant we use: your question, in the accent fill.
// `align="end"` puts it on the right; BubbleContent can render as another element (an article).
import * as React from "react"
import {
  mergeProps,
  renderElement,
  type RenderProp,
} from "@ui-sdk/react/primitive"

import { cn } from "@/lib/utils"

function Bubble({
  align = "start",
  className,
  ...props
}: React.ComponentProps<"div"> & { align?: "start" | "end" }) {
  return (
    <div
      data-slot="bubble"
      data-align={align}
      className={cn(
        "group/bubble relative flex w-fit max-w-4/5 min-w-0 flex-col gap-1 group-data-[align=end]/message:self-end data-[align=end]:self-end *:data-[slot=bubble-content]:bg-bubble-user",
        className
      )}
      {...props}
    />
  )
}

function BubbleContent({
  className,
  render,
  ...props
}: React.ComponentProps<"div"> & { render?: RenderProp }) {
  return renderElement(
    "div",
    mergeProps(
      { "data-slot": "bubble-content" },
      {
        className: cn(
          "w-fit max-w-full min-w-0 overflow-hidden rounded-3xl px-4 py-3 wrap-break-word whitespace-pre-wrap group-data-[align=end]/bubble:self-end",
          className
        ),
      },
      props
    ),
    render
  )
}

export { Bubble, BubbleContent }
