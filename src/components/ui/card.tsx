// Card: shadcn's card, restyled as Settings' flat block: a bordered, rounded box whose rows (Item) sit inside, with no shadow, ring or padding.
import type * as React from "react"

import { cn } from "@/lib/utils"

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "group/card flex flex-col rounded-2xl border border-border-strong text-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Card }
