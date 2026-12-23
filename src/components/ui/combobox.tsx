// Combobox: ui-sdk's combobox as a hairline field with a chevron, its options in a popover, or a sheet from the bottom on a phone (presentation "auto").
import type * as React from "react"
import {
  Combobox as ComboboxPrimitive,
  ComboboxContent as ComboboxContentPrimitive,
  ComboboxCreate as ComboboxCreatePrimitive,
  ComboboxEmpty as ComboboxEmptyPrimitive,
  ComboboxInput as ComboboxInputPrimitive,
  ComboboxItem as ComboboxItemPrimitive,
  ComboboxItemIndicator,
  ComboboxLabel as ComboboxLabelPrimitive,
  ComboboxList,
  ComboboxTrigger,
} from "@ui-sdk/react/combobox"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

import { fieldBox } from "@/components/ui/field-box"
import { cn } from "@/lib/utils"

function Combobox<T = string>(
  props: React.ComponentProps<typeof ComboboxPrimitive<T>>
) {
  return <ComboboxPrimitive<T> presentation="auto" {...props} />
}

/** The field: its text input and the chevron that opens the options. */
function ComboboxField({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxInputPrimitive>) {
  return (
    <div className="relative flex">
      <ComboboxInputPrimitive
        className={cn(fieldBox, "w-full min-w-0 flex-1 ps-3 pe-10", className)}
        {...props}
      />
      <ComboboxTrigger
        aria-label="Show options"
        className="absolute end-1 top-1 flex size-8 press items-center justify-center rounded-full text-muted-foreground outline-hidden after:absolute after:-inset-1 hover:bg-secondary-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:bg-secondary-active"
      >
        <ChevronDownIcon aria-hidden className="size-4" />
      </ComboboxTrigger>
    </div>
  )
}

function ComboboxContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ComboboxContentPrimitive>) {
  return (
    <ComboboxContentPrimitive
      sideOffset={4}
      className={cn(
        "flex flex-col overflow-hidden border border-border-strong bg-popover p-2 text-popover-foreground outline-hidden",
        "data-[presentation=popover]:fixed data-[presentation=popover]:max-h-(--available-height) data-[presentation=popover]:w-(--anchor-width) data-[presentation=popover]:popup-motion data-[presentation=popover]:rounded-overlay data-[presentation=popover]:shadow-popover",
        "data-[presentation=sheet]:sheet-handle data-[presentation=sheet]:sheet-tall data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-overlay data-[presentation=sheet]:border-b-0 data-[presentation=sheet]:pt-2 data-[presentation=sheet]:safe-area-bottom data-[presentation=sheet]:sheet-bleed",
        className
      )}
      {...props}
    >
      {children}
    </ComboboxContentPrimitive>
  )
}

function ComboboxLabel({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxLabelPrimitive>) {
  return (
    <ComboboxLabelPrimitive
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function ComboboxOptions({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxList>) {
  return (
    <ComboboxList
      className={cn("min-h-0 overflow-y-auto overscroll-contain", className)}
      {...props}
    />
  )
}

function ComboboxItem<T = string>({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxItemPrimitive<T>>, "children"> & {
  children?: React.ReactNode
}) {
  return (
    <ComboboxItemPrimitive<T>
      className={cn(
        "relative flex min-h-8 items-center rounded-item py-0.75 ps-2 pe-8 text-sm wrap-anywhere outline-hidden select-none active:bg-accent active:text-accent-foreground in-data-[presentation=sheet]:min-h-12 in-data-[presentation=sheet]:ps-3 in-data-[presentation=sheet]:text-base highlighted:bg-accent highlighted:text-accent-foreground",
        className
      )}
      {...props}
    >
      {children}
      <ComboboxItemIndicator className="pointer-events-none absolute end-2 flex items-center text-muted-foreground [&_svg]:size-4">
        <CheckIcon aria-hidden />
      </ComboboxItemIndicator>
    </ComboboxItemPrimitive>
  )
}

function ComboboxEmpty({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxEmptyPrimitive>) {
  return (
    <ComboboxEmptyPrimitive
      className={cn("px-2 py-1.5 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

/** The option that offers the typed text as a new choice when no option matches it. */
function ComboboxCreate({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxCreatePrimitive>) {
  return (
    <ComboboxCreatePrimitive
      className={cn(
        "flex min-h-8 items-center gap-2 rounded-item px-2 py-0.75 text-sm outline-hidden select-none active:bg-accent active:text-accent-foreground in-data-[presentation=sheet]:min-h-12 in-data-[presentation=sheet]:px-3 in-data-[presentation=sheet]:text-base highlighted:bg-accent highlighted:text-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

export {
  Combobox,
  ComboboxContent,
  ComboboxCreate,
  ComboboxEmpty,
  ComboboxField,
  ComboboxItem,
  ComboboxLabel,
  ComboboxOptions,
}
