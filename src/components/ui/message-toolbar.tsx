// MessageToolbar: the icon actions under a message, ui-sdk's Toolbar (Tab enters once, arrows move). `reveal="hover"` shows it on hover or focus; touch always shows it. `menuOnTouch` hides it from the eye on touch (screen readers keep it), because the message's long-press menu holds the same actions.
import type * as React from "react"
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar"

import { cn } from "@/lib/utils"

function MessageToolbar({
  className,
  reveal = "always",
  menuOnTouch = false,
  align = "start",
  ...props
}: React.ComponentProps<typeof Toolbar> & {
  reveal?: "always" | "hover"
  menuOnTouch?: boolean
  align?: "start" | "end"
}) {
  return (
    <Toolbar
      data-slot="message-toolbar"
      data-reveal={reveal}
      data-menu-on-touch={menuOnTouch ? "" : undefined}
      data-align={align}
      className={cn(
        "flex items-center gap-0.5 data-[align=end]:-me-0.5 data-[align=end]:self-end data-[align=start]:-ms-0.5 data-[reveal=hover]:opacity-0 data-[reveal=hover]:transition-opacity data-[reveal=hover]:duration-fast data-[reveal=hover]:ease-standard data-[reveal=hover]:group-hover/message:opacity-100 data-[reveal=hover]:focus-within:opacity-100 data-menu-on-touch:pointer-coarse:sr-only data-[reveal=hover]:pointer-coarse:opacity-100",
        className
      )}
      {...props}
    />
  )
}

const MessageToolbarButton = ToolbarButton

export { MessageToolbar, MessageToolbarButton }
