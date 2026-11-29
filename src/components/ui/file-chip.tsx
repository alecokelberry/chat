// File chip: a document's tile (chat/attachments.tsx). A long name gives way in the middle, keeping its last 8 characters; the whole name is its title.
import type * as React from "react"
import { FileTextIcon } from "lucide-react"

import { cn } from "@/lib/utils"

const TAIL = 8

function FileChip({
  name,
  kind,
  className,
  ...props
}: React.ComponentProps<"div"> & { name: string; kind: string }) {
  return (
    <div
      data-slot="file-chip"
      title={name}
      className={cn(
        "flex h-14 w-44 shrink-0 items-center gap-2.5 rounded-xl border border-border bg-muted px-2.5 text-start",
        className
      )}
      {...props}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground [&_svg]:size-4">
        <FileTextIcon aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col">
        <FileName name={name} />
        <span className="text-xs text-muted-foreground">{kind}</span>
      </span>
    </div>
  )
}

function FileName({ name }: { name: string }) {
  if (name.length <= TAIL * 2)
    return (
      <span className="flex min-w-0 text-sm font-medium text-foreground">
        <span className="truncate">{name}</span>
      </span>
    )
  return (
    <span className="flex min-w-0 text-sm font-medium text-foreground">
      <span className="sr-only">{name}</span>
      <span aria-hidden className="truncate">
        {name.slice(0, -TAIL)}
      </span>
      <span aria-hidden className="shrink-0">
        {name.slice(-TAIL)}
      </span>
    </span>
  )
}

export { FileChip, FileName }
