// File input: ui-sdk's file input with the composer's look, plus a page-wide drop zone that shows an overlay only while files are dragged over the window (invisible, so out of the accessibility tree, until then).
import type * as React from "react"
import {
  createFileInputController,
  FileInput,
  FileInputDropzone as FileInputDropzonePrimitive,
  FileInputItem as FileInputItemPrimitive,
  FileInputItemRemove as FileInputItemRemovePrimitive,
  FileInputList as FileInputListPrimitive,
} from "@ui-sdk/react/file-input"

import { cn } from "@/lib/utils"

function FileInputDropOverlay({
  className,
  ...props
}: Omit<React.ComponentProps<typeof FileInputDropzonePrimitive>, "target">) {
  return (
    <FileInputDropzonePrimitive
      target="document"
      className={cn(
        "pointer-events-none invisible fixed inset-0 z-50 flex items-center justify-center bg-overlay text-base font-medium text-foreground opacity-0 transition-all transition-discrete duration-fast ease-standard data-dragging:pointer-events-auto data-dragging:visible data-dragging:opacity-100",
        className
      )}
      {...props}
    />
  )
}

function FileInputList({
  className,
  align = "start",
  ...props
}: React.ComponentProps<typeof FileInputListPrimitive> & {
  align?: "start" | "end"
}) {
  return (
    <FileInputListPrimitive
      className={cn(
        align === "end" && "*:first:ms-auto",
        "flex scroll-fade-x scrollbar-none gap-2 overflow-x-auto overscroll-x-contain px-1 pt-2 pb-1 outline-hidden contain-inline-size",
        className
      )}
      {...props}
    />
  )
}

function FileInputItem({
  className,
  ...props
}: React.ComponentProps<typeof FileInputItemPrimitive>) {
  return (
    <FileInputItemPrimitive
      className={cn(
        "relative flex h-14 min-w-14 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-muted-foreground outline-hidden no-touch-callout focus-visible:ring-2 focus-visible:ring-ring has-data-[slot=attachment]:border-0 has-data-[slot=attachment]:bg-transparent [&>img]:aspect-square [&>img]:h-full [&>img]:rounded-xl [&>img]:object-cover",
        className
      )}
      {...props}
    />
  )
}

function FileInputItemRemove({
  className,
  ...props
}: React.ComponentProps<typeof FileInputItemRemovePrimitive>) {
  return (
    <FileInputItemRemovePrimitive
      className={cn(
        "absolute -end-1.5 -top-1.5 flex size-5 press items-center justify-center rounded-full border border-border-strong bg-popover text-foreground after:absolute after:-inset-2 hover:bg-secondary-hover pointer-coarse:after:-inset-2.5 [&_svg]:size-3",
        className
      )}
      {...props}
    />
  )
}

export {
  createFileInputController,
  FileInput,
  FileInputDropOverlay,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
}
