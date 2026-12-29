// Toasts, in shadcn's shape (Toaster, Toast, ToastContent, ToastTitle, ToastDescription, ToastAction, toast): Toaster is mounted once by the root document and renders what toast() shows, through ui-sdk's OverlayHost; look in DESIGN.md.
// We keep OverlayHost over shadcn's bare ToastRegion because it places the stack (at the bottom, never the top: Safari tints its status bar from a dark toast there; above anything marked data-toast-avoid, see lib/toast-lift.ts) and our own `toast-stack` transitions move it, not tw-animate-css. lib/toast-on-top.ts keeps the region above backdrops ui-sdk doesn't raise it over.
// Test builds put toast() on window so e2e can show one. Agents see the region while a toast shows (so they can press Undo); empty, it's left out.
import { OverlayHost } from "@ui-sdk/react/overlays"
import * as ToastPrimitive from "@ui-sdk/react/toast"
import { useEffect } from "react"
import type * as React from "react"

import { keepToastsOnTop } from "@/lib/toast-on-top"
import { watchToastLift } from "@/lib/toast-lift"
import { cn } from "@/lib/utils"

const toast = ToastPrimitive.toast

if (import.meta.env.MODE === "test" && typeof window !== "undefined") {
  Object.assign(window, { toast })
}

function Toast({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.Toast>) {
  return (
    <ToastPrimitive.Toast
      className={cn(
        "toast-stack rounded-xl bg-toast text-foreground shadow-elevated ring-1 ring-border outline-hidden ring-inset focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
      {...props}
    />
  )
}

function ToastContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="toast-content"
      className={cn("flex items-center gap-3 px-3 py-2.5", className)}
      {...props}
    />
  )
}

function ToastTitle({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastTitle>) {
  return (
    <ToastPrimitive.ToastTitle
      className={cn("text-xs font-medium", className)}
      {...props}
    />
  )
}

function ToastDescription({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastDescription>) {
  return (
    <ToastPrimitive.ToastDescription
      className={cn("text-sm text-ink-secondary", className)}
      {...props}
    />
  )
}

function ToastAction({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.ToastAction>) {
  return (
    <ToastPrimitive.ToastAction
      className={cn(
        "ms-5 shrink-0 press rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground outline-hidden hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring active:bg-primary-active",
        className
      )}
      {...props}
    />
  )
}

function Toaster() {
  useEffect(watchToastLift, [])
  useEffect(() => keepToastsOnTop(toast), [])
  return (
    <OverlayHost
      toast={{
        side: "bottom",
        align: "end",
        className: "dark toast-region outline-hidden",
        children: (item) => (
          <Toast>
            <ToastContent>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <ToastTitle />
                <ToastDescription />
              </div>
              {item.action !== undefined && <ToastAction />}
            </ToastContent>
          </Toast>
        ),
      }}
    />
  )
}

export { Toaster, toast }
