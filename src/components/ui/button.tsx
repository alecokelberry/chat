// Button: ui-sdk's button (keyboard, focus, pending while an async onClick runs) with the design system's look. `glass` is Grok's round blurred button for what floats over content (the header's buttons, Jump to latest): the blur goes under reduced transparency, and forced colors keep its border.
import type * as React from "react"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const INK =
  "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active"

const GLASS =
  "border-border-strong bg-popover/60 shadow-tooltip backdrop-blur-lg backdrop-saturate-150 hover:bg-popover/80 active:bg-popover reduced-transparency:bg-popover reduced-transparency:backdrop-filter-none"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 press items-center justify-center gap-2 rounded-full border border-transparent bg-clip-padding text-base font-medium whitespace-nowrap outline-hidden select-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        ghost:
          "text-muted-foreground hover:bg-secondary-hover hover:text-foreground active:bg-secondary-active",
        primary: INK,
        danger:
          "h-14 w-full justify-start gap-3 rounded-2xl border-0 bg-muted px-4 font-normal text-destructive-foreground hover:bg-secondary-hover active:bg-secondary-active",
        outline:
          "border-border-strong bg-transparent text-foreground hover:bg-secondary-hover active:bg-secondary-active",
        prompt:
          "h-15 w-full justify-between gap-3 rounded-full border-border-strong bg-surface ps-5 pe-2.25 text-base font-normal text-foreground hover:border-input aria-busy:opacity-100 [&>[data-slot=prompt-go]]:flex [&>[data-slot=prompt-go]]:size-10 [&>[data-slot=prompt-go]]:shrink-0 [&>[data-slot=prompt-go]]:items-center [&>[data-slot=prompt-go]]:justify-center [&>[data-slot=prompt-go]]:rounded-full [&>[data-slot=prompt-go]]:bg-send [&>[data-slot=prompt-go]]:text-primary-foreground [&>[data-slot=prompt-go]_svg]:size-4.5",
        send: "bg-send text-primary-foreground hover:bg-send/90 active:bg-send/80 disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100 aria-disabled:bg-secondary aria-disabled:text-muted-foreground aria-disabled:opacity-100 [&_svg:not([class*='size-'])]:size-4.5",
        stop: `${INK} [&_svg:not([class*='size-'])]:size-3`,
        starter:
          "h-auto min-h-10 w-full justify-start gap-3 rounded-xl px-3 py-2 text-start font-normal whitespace-normal text-muted-foreground hover:bg-secondary-hover hover:text-foreground active:bg-secondary-active [&_svg:not([class*='size-'])]:size-5",
        row: "h-auto w-full justify-between gap-3 rounded-xl px-3 py-2 text-start font-normal whitespace-normal text-foreground hover:bg-secondary-hover active:bg-secondary-active aria-[current=true]:bg-secondary",
        file: "h-14 w-full justify-start gap-3 rounded-xl px-3 text-start font-normal text-foreground hover:bg-secondary-hover active:bg-secondary-active",
        tile: "aspect-square w-full flex-col gap-1 overflow-hidden rounded-xl border-border bg-muted p-2 text-center font-normal whitespace-normal text-foreground hover:bg-secondary-hover active:bg-secondary-active [&_svg:not([class*='size-'])]:size-6 [&>img]:absolute [&>img]:inset-0 [&>img]:size-full [&>img]:object-cover",
        overlay:
          "bg-popover/80 text-foreground group-focus-within/file:opacity-100 group-hover/file:opacity-100 hover:bg-popover data-open:opacity-100 pointer-fine:opacity-0",
        glass: `${GLASS} text-foreground`,
        field: `${GLASS} text-row font-normal text-muted-foreground`,
      },
      size: {
        default: "h-9 px-3 py-2 pointer-coarse:h-10",
        circle: "size-8 after:absolute after:-inset-1",
        glass:
          "size-10 after:absolute after:-inset-1 [&_svg:not([class*='size-'])]:size-icon",
        field: "h-12 min-w-0 flex-1 justify-start gap-2 px-4",
        bar: "size-12 after:absolute after:-inset-0.5 [&_svg:not([class*='size-'])]:size-icon",
        sm: "h-8 gap-1.5 px-2.5 text-sm has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        action:
          "size-5 after:absolute after:-inset-2 pointer-coarse:after:-inset-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        header:
          "size-7 after:absolute after:-inset-1.5 [&_svg:not([class*='size-'])]:size-icon",
        edit: "size-6 after:absolute after:-inset-1 pointer-coarse:after:-inset-2 [&_svg:not([class*='size-'])]:size-3.5",
        thumbnail:
          "size-16 overflow-hidden rounded-xl border-border sm:size-20 [&>img]:size-full [&>img]:object-cover",
        none: "",
      },
    },
    defaultVariants: { variant: "ghost", size: "default" },
  }
)

function Button({
  className,
  variant = "ghost",
  size = "default",
  ...props
}: React.ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
