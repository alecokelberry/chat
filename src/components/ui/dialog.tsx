// Dialog: ui-sdk's dialog as a raised panel, a sheet from the bottom on a touch phone. It appears at once (keyboard actions never animate, DESIGN.md › Motion); only the scrim fades.
// A phone sheet floats 8px inside the screen's edges (sheet-float) and moves only by ui-sdk's own translate; `edge` (the chat's image viewer) and `full` (the library's) stay edge to edge, so a photo's corners aren't cut, with the fill carried below (sheet-bleed).
// `screen` makes the phone's sheet a whole screen instead (no handle, corners or dim, since no page shows behind it; Search); `full` (the library's viewers, always a plain full-screen dialog) covers the page too: data-screen tells the status bar not to dim, on any presentation.
import type * as React from "react"
import { useShortcut } from "@ui-sdk/react/shortcuts"
import {
  Dialog as DialogPrimitive,
  DialogBackdrop as DialogBackdropPrimitive,
  DialogClose as DialogClosePrimitive,
  DialogContent as DialogContentPrimitive,
  DialogTitle,
  createDialogController,
} from "@ui-sdk/react/dialog"

import { XIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type DialogController = ReturnType<typeof createDialogController>

function useDialogShortcut(
  controller: DialogController,
  shortcut: string,
  content: React.RefObject<HTMLElement | null>,
  description: string,
  open: () => void = () => void controller.open()
) {
  useShortcut(shortcut, open, {
    description,
    allowInInput: true,
  })
  useShortcut(shortcut, () => controller.close(), {
    layer: content,
    allowInInput: true,
  })
}

function Dialog(props: React.ComponentProps<typeof DialogPrimitive>) {
  return <DialogPrimitive presentation="auto" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogBackdropPrimitive>) {
  return (
    <DialogBackdropPrimitive
      className={cn(
        "fixed inset-0 bg-overlay transition-opacity duration-pane ease-standard data-ending-style:opacity-0 data-starting-style:opacity-0 data-[presentation=sheet]:hidden",
        className
      )}
      {...props}
    />
  )
}

const sheetSize = (fit: boolean, screen: boolean) =>
  fit
    ? "data-[presentation=sheet]:sheet-fit"
    : screen
      ? "data-[presentation=sheet]:sheet-screen"
      : "data-[presentation=sheet]:sheet-tall"

/** `data-screen` marks a surface that covers the whole page (Search's sheet, the library's full-screen viewers), so the status bar keeps the page color under it instead of dimming. */
const wholeScreen = (screen: boolean, full: boolean) =>
  screen || full ? "" : undefined

const sheetShape = (full: boolean, edge: boolean, screen: boolean) =>
  screen
    ? null
    : full || edge
      ? "data-[presentation=sheet]:sheet-handle data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-overlay data-[presentation=sheet]:border-b-0 data-[presentation=sheet]:pt-2 data-[presentation=sheet]:sheet-bleed"
      : "data-[presentation=sheet]:sheet-handle data-[presentation=sheet]:sheet-float data-[presentation=sheet]:rounded-overlay data-[presentation=sheet]:pt-2 data-[presentation=sheet]:pb-safe"

function DialogContent({
  className,
  children,
  wide = false,
  fit = false,
  full = false,
  screen = false,
  edge = false,
  ...props
}: React.ComponentProps<typeof DialogContentPrimitive> & {
  wide?: boolean
  fit?: boolean
  full?: boolean
  screen?: boolean
  edge?: boolean
}) {
  return (
    <>
      <DialogOverlay />
      <DialogContentPrimitive
        className={cn(
          full
            ? "fixed inset-0 flex flex-col overflow-hidden bg-background pt-safe px-safe pb-safe text-foreground outline-hidden"
            : "flex flex-col overflow-hidden border border-border-strong bg-popover text-popover-foreground outline-hidden",
          !full &&
            "data-[presentation=dialog]:fixed data-[presentation=dialog]:top-dialog-top data-[presentation=dialog]:dialog-inset data-[presentation=dialog]:mx-auto data-[presentation=dialog]:max-h-dialog-height data-[presentation=dialog]:max-w-dialog data-[presentation=dialog]:rounded-overlay data-[presentation=dialog]:shadow-dialog",
          sheetSize(fit, screen),
          wide &&
            "md:data-[presentation=dialog]:h-dialog-height md:data-[presentation=dialog]:max-w-dialog-wide",
          sheetShape(full, edge, screen),
          className
        )}
        data-screen={wholeScreen(screen, full)}
        {...props}
      >
        {children}
      </DialogContentPrimitive>
    </>
  )
}

/** A round X that closes the dialog; `glass` is the blurred 40px button of a full-screen sheet. */
function DialogClose({
  className,
  glass = false,
  ...props
}: React.ComponentProps<typeof DialogClosePrimitive> & { glass?: boolean }) {
  return (
    <DialogClosePrimitive
      aria-label="Close"
      className={cn(
        glass
          ? buttonVariants({ variant: "glass", size: "glass" })
          : buttonVariants({ size: "circle" }),
        "rounded-full",
        className
      )}
      {...props}
    >
      <XIcon className="size-icon" aria-hidden />
    </DialogClosePrimitive>
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  createDialogController,
  useDialogShortcut,
  type DialogController,
}
