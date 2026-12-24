// Message: shadcn's message row, cut to the two parts the thread uses. `align="end"` puts your own on the right; MessageContent stacks what a message holds (attachments, bubble, actions).
import * as React from "react"
import { cn } from "@/lib/utils"

function Message({
  className,
  align = "start",
  ...props
}: React.ComponentProps<"div"> & { align?: "start" | "end" }) {
  return (
    <div
      data-slot="message"
      data-align={align}
      className={cn(
        "group/message relative flex w-full min-w-0 gap-2 data-[align=end]:flex-row-reverse",
        className
      )}
      {...props}
    />
  )
}

function MessageContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="message-content"
      className={cn(
        "flex w-full min-w-0 flex-col gap-2.5 wrap-break-word group-data-[align=end]/message:*:[&[data-slot]:not([data-slot$=viewport])]:self-end",
        className
      )}
      {...props}
    />
  )
}

export { Message, MessageContent }
