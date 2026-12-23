// A page's <main>: the skip link's target (id="main", focusable by script, no focus ring). Every page uses it, so the
// shell lives here once; each page passes only its own layout classes.
import type * as React from "react"

import { cn } from "@/lib/utils"

function Page({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className={cn("outline-hidden", className)}
      {...props}
    />
  )
}

export { Page }
