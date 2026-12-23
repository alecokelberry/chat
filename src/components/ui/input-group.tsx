// InputGroup: shadcn's input group, restyled: a row that holds a field and buttons inside one box. Pressing a button there keeps focus in the field, so the field's blur doesn't end an edit before the click lands.
import type * as React from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

function InputGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-group"
      role="group"
      className={cn("flex min-w-0 items-center", className)}
      {...props}
    />
  )
}

function InputGroupAddon({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-group-addon"
      className={cn("flex shrink-0 items-center gap-0.5", className)}
      {...props}
    />
  )
}

function InputGroupButton({
  size = "edit",
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      size={size}
      onMouseDown={(event) => event.preventDefault()}
      {...props}
    />
  )
}

export { InputGroup, InputGroupAddon, InputGroupButton }
