// Attachment: a document's tile, from shadcn's registry Attachment (media, content, title, description), restyled to our chip. Used in the composer and in a sent question (chat/attachments.tsx).
// AttachmentName gives way in the middle, keeping the last 8 characters; the whole name stays readable to screen readers and as the title.
import type * as React from "react"

import { FileTextIcon } from "lucide-react"

import { cn } from "@/lib/utils"

const TAIL = 8

function Attachment({
  className,
  state = "done",
  ...props
}: React.ComponentProps<"div"> & {
  state?: "idle" | "uploading" | "processing" | "error" | "done"
}) {
  return (
    <div
      data-slot="attachment"
      data-state={state}
      className={cn(
        "group/attachment flex h-14 w-44 max-w-full min-w-0 shrink-0 items-center gap-2.5 rounded-xl border border-border bg-muted px-2.5 text-start text-sm",
        className
      )}
      {...props}
    />
  )
}

function AttachmentMedia({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-media"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground [&_svg]:pointer-events-none [&_svg]:size-4",
        className
      )}
      {...props}
    />
  )
}

function AttachmentContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-content"
      className={cn("flex max-w-full min-w-0 flex-1 flex-col", className)}
      {...props}
    />
  )
}

function AttachmentTitle({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-title"
      className={cn(
        "flex min-w-0 text-sm font-medium text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AttachmentName({ name }: { name: string }) {
  if (name.length <= TAIL * 2)
    return (
      <AttachmentTitle>
        <span className="truncate">{name}</span>
      </AttachmentTitle>
    )
  return (
    <AttachmentTitle>
      <span className="sr-only">{name}</span>
      <span aria-hidden className="truncate">
        {name.slice(0, -TAIL)}
      </span>
      <span aria-hidden className="shrink-0">
        {name.slice(-TAIL)}
      </span>
    </AttachmentTitle>
  )
}

function AttachmentDescription({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-description"
      className={cn("block truncate text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

/** A document's tile: icon, middle-truncated name, kind. */
function DocumentAttachment({
  name,
  kind,
  ...props
}: Omit<React.ComponentProps<typeof Attachment>, "children"> & {
  name: string
  kind: string
}) {
  return (
    <Attachment title={name} {...props}>
      <AttachmentMedia>
        <FileTextIcon aria-hidden />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentName name={name} />
        <AttachmentDescription>{kind}</AttachmentDescription>
      </AttachmentContent>
    </Attachment>
  )
}

export {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentName,
  AttachmentTitle,
  DocumentAttachment,
}
