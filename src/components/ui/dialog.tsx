// Dialog: ui-sdk's dialog as a raised panel, a sheet from the bottom on a touch phone. It appears at once (keyboard actions never animate, DESIGN.md › Motion); only the scrim fades.
// The sheet's fill is carried below its edge (sheet-bleed) and moves only by ui-sdk's own translate.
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

function DialogContent({
  className,
  children,
  wide = false,
  fit = false,
  full = false,
  ...props
}: React.ComponentProps<typeof DialogContentPrimitive> & {
  wide?: boolean
  fit?: boolean
  full?: boolean
}) {
  return (
    <>
      <DialogOverlay />
      <DialogContentPrimitive
        className={cn(
          full
            ? "fixed inset-0 flex flex-col overflow-hidden bg-background pt-safe pb-safe text-foreground outline-hidden"
            : "flex flex-col overflow-hidden border border-border-strong bg-popover text-popover-foreground outline-hidden",
          !full &&
            "data-[presentation=dialog]:fixed data-[presentation=dialog]:inset-x-4 data-[presentation=dialog]:top-dialog-top data-[presentation=dialog]:mx-auto data-[presentation=dialog]:max-h-dialog-height data-[presentation=dialog]:max-w-dialog data-[presentation=dialog]:rounded-overlay data-[presentation=dialog]:shadow-dialog",
          fit
            ? "data-[presentation=sheet]:sheet-fit"
            : "data-[presentation=sheet]:sheet-tall",
          wide &&
            "md:data-[presentation=dialog]:h-dialog-height md:data-[presentation=dialog]:max-w-dialog-wide",
          "data-[presentation=sheet]:sheet-handle data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-overlay data-[presentation=sheet]:border-b-0 data-[presentation=sheet]:pt-2 data-[presentation=sheet]:sheet-bleed",
          className
        )}
        {...props}
      >
        {children}
      </DialogContentPrimitive>
    </>
  )
}

/** A round X that closes the dialog; shown on touch only, since a computer has Escape. */
function DialogClose({
  className,
  ...props
}: React.ComponentProps<typeof DialogClosePrimitive>) {
  return (
    <DialogClosePrimitive
      aria-label="Close"
      className={cn(
        buttonVariants({ size: "circle" }),
        "rounded-full pointer-fine:hidden",
        className
      )}
      {...props}
    >
      <XIcon className="size-icon" aria-hidden />
    </DialogClosePrimitive>
  )
}

/** A dialog's visible title, for a form's sheet or window. */
function DialogHeading({
  className,
  ...props
}: React.ComponentProps<typeof DialogTitle>) {
  return <DialogTitle className={cn("text-2xl", className)} {...props} />
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeading,
  DialogTitle,
  createDialogController,
  useDialogShortcut,
  type DialogController,
}
