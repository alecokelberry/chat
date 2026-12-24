// Dropdown Menu: shadcn's names (registry ui-sdk-luma) over ui-sdk's menu with Grok's look; a sheet from the bottom on a phone (presentation "auto", DESIGN.md › Phones).
// As a popover it's `fixed` from the first frame: popups render in place and Safari painted one inside its trigger's row for a few frames.
import type * as React from "react"
import { CheckIcon } from "lucide-react"
import {
  Menu as MenuPrimitive,
  MenuContent as MenuContentPrimitive,
  MenuContextTrigger as DropdownMenuContextTrigger,
  MenuGroup as DropdownMenuGroup,
  MenuGroupLabel as MenuGroupLabelPrimitive,
  MenuItem as MenuItemPrimitive,
  MenuItemIndicator,
  MenuRadioGroup as DropdownMenuRadioGroup,
  MenuRadioItem as MenuRadioItemPrimitive,
  MenuSeparator as MenuSeparatorPrimitive,
  MenuTrigger as DropdownMenuTrigger,
} from "@ui-sdk/react/menu"

import { cn } from "@/lib/utils"

function DropdownMenu(props: React.ComponentProps<typeof MenuPrimitive>) {
  return <MenuPrimitive presentation="auto" {...props} />
}

function DropdownMenuContent({
  className,
  align = "start",
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof MenuContentPrimitive>) {
  return (
    <MenuContentPrimitive
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "overflow-x-hidden overflow-y-auto overscroll-contain border border-border-strong bg-popover p-2 text-popover-foreground outline-hidden",
        "data-[presentation=popover]:fixed data-[presentation=popover]:max-h-(--available-height) data-[presentation=popover]:w-64 data-[presentation=popover]:popup-motion data-[presentation=popover]:rounded-overlay data-[presentation=popover]:shadow-popover",
        "data-[presentation=sheet]:sheet-handle data-[presentation=sheet]:max-h-(--available-height) data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-overlay data-[presentation=sheet]:border-b-0 data-[presentation=sheet]:pt-2 data-[presentation=sheet]:safe-area-bottom data-[presentation=sheet]:sheet-bleed data-[presentation=sheet]:select-none data-[presentation=sheet]:no-touch-callout",
        className
      )}
      {...props}
    />
  )
}

const menuItemClass =
  "relative flex min-h-8 items-center gap-1.5 rounded-item px-2 py-0.75 text-sm outline-hidden select-none active:bg-accent active:text-accent-foreground in-data-[presentation=sheet]:min-h-12 in-data-[presentation=sheet]:px-3 in-data-[presentation=sheet]:text-base data-destructive:text-destructive-foreground data-destructive:active:bg-destructive-foreground/14 data-destructive:active:text-destructive-foreground data-disabled:opacity-50 data-pending:opacity-50 highlighted:bg-accent highlighted:text-accent-foreground data-destructive:highlighted:bg-destructive-foreground/14 data-destructive:highlighted:text-destructive-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-current data-destructive:[&_svg]:text-destructive-foreground"

function DropdownMenuItem({
  className,
  ...props
}: React.ComponentProps<typeof MenuItemPrimitive>) {
  return (
    <MenuItemPrimitive className={cn(menuItemClass, className)} {...props} />
  )
}

function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof MenuRadioItemPrimitive>, "children"> & {
  children: React.ReactNode
}) {
  return (
    <MenuRadioItemPrimitive
      className={cn(menuItemClass, "pe-8", className)}
      {...props}
    >
      {children}
      <MenuItemIndicator className="absolute end-2 flex items-center in-data-[presentation=sheet]:end-3">
        <CheckIcon aria-hidden />
      </MenuItemIndicator>
    </MenuRadioItemPrimitive>
  )
}

function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof MenuSeparatorPrimitive>) {
  return (
    <MenuSeparatorPrimitive
      className={cn("-mx-2 my-1.5 h-px bg-border", className)}
      {...props}
    />
  )
}

function DropdownMenuLabel({
  className,
  ...props
}: React.ComponentProps<typeof MenuGroupLabelPrimitive>) {
  return (
    <MenuGroupLabelPrimitive
      className={cn(
        "flex flex-col px-2 py-1.5 text-sm font-medium text-foreground select-text in-data-[presentation=sheet]:px-3 [&_small]:text-xs [&_small]:font-normal [&_small]:wrap-anywhere [&_small]:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuContextTrigger,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
}
