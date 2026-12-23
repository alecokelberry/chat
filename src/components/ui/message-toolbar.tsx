// MessageToolbar: the icon actions under a message, ui-sdk's Toolbar (Tab enters once, arrows move). `reveal="hover"` shows it on hover or focus; touch always shows it. `reveal="menu"` is the same on a computer, but touch hides it from the eye (screen readers keep it), because the message's long-press menu holds the same actions.
import type * as React from "react"
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar"

import { cn } from "@/lib/utils"

function MessageToolbar({
  className,
  reveal = "always",
  align = "start",
  ...props
}: React.ComponentProps<typeof Toolbar> & {
  reveal?: "always" | "hover" | "menu"
  align?: "start" | "end"
}) {
  return (
    <Toolbar
      data-slot="message-toolbar"
      data-reveal={reveal}
      data-align={align}
      className={cn(
        "flex items-center gap-0.5 data-[align=end]:-me-0.5 data-[align=end]:self-end data-[align=start]:-ms-0.5 data-[reveal=hover]:opacity-0 data-[reveal=hover]:transition-opacity data-[reveal=hover]:duration-fast data-[reveal=hover]:ease-standard data-[reveal=hover]:group-hover/message:opacity-100 data-[reveal=hover]:focus-within:opacity-100 data-[reveal=menu]:opacity-0 data-[reveal=menu]:transition-opacity data-[reveal=menu]:duration-fast data-[reveal=menu]:ease-standard data-[reveal=menu]:group-hover/message:opacity-100 data-[reveal=menu]:focus-within:opacity-100 data-[reveal=hover]:pointer-coarse:opacity-100 data-[reveal=menu]:pointer-coarse:sr-only",
        className
      )}
      {...props}
    />
  )
}

const MessageToolbarButton = ToolbarButton

export { MessageToolbar, MessageToolbarButton }
