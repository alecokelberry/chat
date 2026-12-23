// Avatar: shadcn's ui-sdk avatar as a muted initials circle, decorative (hidden from screen readers and agents). `size` is sm, default or lg.
import type * as React from "react"
import {
  AvatarFallback as AvatarFallbackPrimitive,
  Avatar as AvatarRoot,
} from "@ui-sdk/react/avatar"

import { cn } from "@/lib/utils"

function Avatar({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof AvatarRoot> & {
  size?: "default" | "sm" | "lg"
}) {
  return (
    <AvatarRoot
      aria-hidden
      data-slot="avatar"
      data-size={size}
      className={cn(
        "group/avatar relative flex size-8 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken data-[size=lg]:size-10 data-[size=sm]:size-6 dark:after:mix-blend-lighten",
        className
      )}
      {...props}
    />
  )
}

function AvatarFallback({
  className,
  ...props
}: React.ComponentProps<typeof AvatarFallbackPrimitive>) {
  return (
    <AvatarFallbackPrimitive
      className={cn(
        "flex size-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground group-data-[size=lg]/avatar:text-base group-data-[size=sm]/avatar:text-xs",
        className
      )}
      {...props}
    />
  )
}

export { Avatar, AvatarFallback }
