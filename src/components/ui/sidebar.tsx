// The sidebar's parts: a column from md (a rail when collapsed, data-collapsed) and a ui-sdk Drawer on phones.
// Rows are ui-sdk Buttons rendering the router's link (ui-sdk Button docs, Links), so agents can find and press them.
import * as React from "react"
import { ChevronDownIcon, PanelLeftIcon, SearchIcon } from "lucide-react"
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible"
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/react/drawer"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { BrandMark } from "@/components/ui/brand-mark"
import { useShortcut } from "@ui-sdk/react/shortcuts"
import { cva, type VariantProps } from "class-variance-authority"

import { Button, buttonVariants } from "@/components/ui/button"
import { MenuTrigger } from "@/components/ui/menu"
import {
  Tooltip,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

function Sidebar({
  collapsed = false,
  instant = false,
  className,
  ...props
}: React.ComponentProps<"nav"> & { collapsed?: boolean; instant?: boolean }) {
  return (
    <nav
      data-slot="sidebar"
      data-collapsed={collapsed || undefined}
      data-instant={instant || undefined}
      className={cn(
        "group/sidebar hidden w-sidebar shrink-0 flex-col overflow-hidden border-e border-sidebar-border bg-sidebar text-sidebar-foreground transition-sidebar data-collapsed:w-sidebar-rail data-instant:transition-none motion-reduce:transition-none md:flex",
        className
      )}
      {...props}
    />
  )
}

const TOGGLE_SHORTCUT = "mod+b"

const NEW_CHAT_SHORTCUT = "mod+j"

function useNewChatShortcut(onNewChat: () => void) {
  useShortcut(NEW_CHAT_SHORTCUT, onNewChat, {
    description: "New chat",
    allowInInput: true,
  })
}

function SidebarToggle({
  collapsed,
  shortcut,
  onToggle,
  children,
}: {
  collapsed: boolean
  shortcut: boolean
  onToggle: (fromKeyboard: boolean) => void
  children?: React.ReactNode
}) {
  useShortcut(shortcut ? TOGGLE_SHORTCUT : null, () => onToggle(true), {
    description: "Collapse or expand the sidebar",
  })
  return (
    <div className="flex h-sidebar-header shrink-0 items-center px-3">
      <Tooltip shortcut={TOGGLE_SHORTCUT}>
        <TooltipTrigger
          render={
            <Button
              data-slot="sidebar-toggle"
              variant="ghost"
              size="circle"
              aria-label="Sidebar"
              aria-expanded={!collapsed}
              className="rounded-lg text-sidebar-icon"
              onClick={() => onToggle(false)}
            />
          }
        >
          <PanelLeftIcon aria-hidden className="size-icon" />
        </TooltipTrigger>
        <TooltipContent side="right">
          {collapsed ? "Expand" : "Collapse"}
          <TooltipShortcut />
        </TooltipContent>
      </Tooltip>
      <div className="ms-1 flex group-data-collapsed/sidebar:hidden">
        {children}
      </div>
      <BrandMark
        tone="icon"
        className="ms-auto me-1 size-icon group-data-collapsed/sidebar:hidden"
      />
    </div>
  )
}

function SidebarSearchTrigger({
  shortcut,
  tooltip = true,
  tooltipSide = "bottom",
  onIntent,
  onOpen,
}: {
  shortcut: string
  tooltip?: boolean
  tooltipSide?: "bottom" | "right"
  onIntent?: () => void
  onOpen: () => void
}) {
  return (
    <Tooltip disabled={!tooltip} shortcut={shortcut}>
      <TooltipTrigger
        render={
          <Button
            data-slot="sidebar-search"
            variant="ghost"
            size="circle"
            aria-label="Search"
            aria-haspopup="dialog"
            className="rounded-lg text-sidebar-icon"
            onPointerEnter={onIntent}
            onPointerDown={onIntent}
            onFocus={onIntent}
            onClick={onOpen}
          />
        }
      >
        <SearchIcon aria-hidden className="size-icon" />
      </TooltipTrigger>
      <TooltipContent side={tooltipSide}>
        Search
        <TooltipShortcut />
      </TooltipContent>
    </Tooltip>
  )
}

function SidebarDrawer(
  props: Omit<React.ComponentProps<typeof Drawer>, "side">
) {
  return <Drawer side="start" {...props} />
}

function SidebarDrawerTrigger(
  props: React.ComponentProps<typeof DrawerTrigger>
) {
  return (
    <DrawerTrigger
      data-slot="sidebar-trigger"
      aria-label="Open sidebar"
      className={cn(buttonVariants({ size: "circle" }), "rounded-lg")}
      {...props}
    >
      <PanelLeftIcon className="size-icon" />
    </DrawerTrigger>
  )
}

function SidebarDrawerContent({
  title,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof DrawerContent>, "children"> & {
  title: string
  children: React.ReactNode
}) {
  return (
    <>
      <DrawerBackdrop className="fixed inset-0 z-40 bg-overlay" />
      <DrawerContent
        className={cn(
          "flex h-full w-sidebar flex-col bg-sidebar pt-safe pb-safe text-sidebar-foreground shadow-dialog outline-hidden",
          className
        )}
        {...props}
      >
        <DrawerTitle className="sr-only">{title}</DrawerTitle>
        {children}
      </DrawerContent>
    </>
  )
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn(
        "flex h-sidebar-header shrink-0 items-center px-2.5",
        className
      )}
      {...props}
    />
  )
}

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn("mt-auto shrink-0 px-2.5 pb-2", className)}
      {...props}
    />
  )
}

function SidebarGroup({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  const id = React.useId()
  return (
    <section
      data-slot="sidebar-group"
      aria-labelledby={id}
      className="flex flex-col px-1.5 py-0.5"
    >
      <h2
        id={id}
        className="mx-1 ps-2.25 pe-3 pt-2.5 pb-1 text-label font-medium text-sidebar-muted select-none"
      >
        {label}
      </h2>
      <ul className="flex flex-col gap-px">{children}</ul>
    </section>
  )
}

function SidebarSection({
  label,
  open,
  onOpenChange,
  actions,
  children,
}: {
  label: string
  open: boolean
  onOpenChange: (open: boolean) => void
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  const id = React.useId()
  return (
    <Collapsible
      data-slot="sidebar-section"
      open={open}
      onOpenChange={onOpenChange}
      render={<section aria-labelledby={id} />}
      className="flex flex-col pt-1.5"
    >
      <div className="mx-2.5 flex h-8 items-center">
        <h2 className="flex min-w-0">
          <CollapsibleTrigger
            id={id}
            className="group/section flex h-8 items-center gap-1 rounded-md ps-2.25 pe-1.5 text-label font-medium text-sidebar-muted ring-sidebar-ring outline-hidden select-none hover:text-sidebar-foreground focus-visible:ring-2"
          >
            {label}
            <ChevronDownIcon
              aria-hidden
              className="size-3.5 transition-transform duration-fast ease-standard group-data-closed/section:-rotate-90 rtl:group-data-closed/section:rotate-90"
            />
          </CollapsibleTrigger>
        </h2>
        <div className="ms-auto flex items-center gap-0.5 pe-1.5 pointer-coarse:gap-4">
          {actions}
        </div>
      </div>
      <CollapsiblePanel className="h-(--collapsible-panel-height) overflow-hidden transition-collapse data-ending-style:h-0 data-starting-style:h-0">
        {children}
      </CollapsiblePanel>
    </Collapsible>
  )
}

function SidebarSectionAction({
  className,
  ...props
}: React.ComponentProps<typeof ButtonPrimitive>) {
  return (
    <ButtonPrimitive
      data-slot="sidebar-section-action"
      className={cn(
        "relative flex size-6 press items-center justify-center rounded-md text-sidebar-icon ring-sidebar-ring outline-hidden select-none after:absolute after:-inset-2 hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 active:bg-sidebar-accent data-open:bg-sidebar-accent data-open:text-sidebar-foreground pointer-fine:after:hidden [&>svg]:size-4 [&>svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

function SidebarItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-item"
      className={cn("group/item relative mx-1", className)}
      {...props}
    />
  )
}

function SidebarRowAction({
  className,
  ...props
}: React.ComponentProps<typeof MenuTrigger>) {
  return (
    <MenuTrigger
      data-slot="sidebar-row-action"
      className={cn(
        "absolute end-1.5 top-2 flex size-6 items-center justify-center rounded-md text-sidebar-icon opacity-0 ring-sidebar-ring outline-hidden select-none no-touch-callout group-focus-within/item:opacity-100 group-hover/item:opacity-100 after:absolute after:-inset-2 hover:text-sidebar-foreground focus-visible:opacity-100 focus-visible:ring-2 data-open:bg-sidebar-accent data-open:text-sidebar-foreground data-open:opacity-100 pointer-coarse:opacity-100 pointer-fine:after:hidden pointer-fine:hover:bg-sidebar-accent [&>svg]:size-3.5 [&>svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

function SidebarRowEdit({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-row-edit"
      className={cn(
        "flex h-10 w-full items-center gap-2 rounded-item bg-sidebar-accent ps-3 pe-2 text-sidebar-accent-foreground",
        className
      )}
      {...props}
    />
  )
}

const sidebarRowVariants = cva(
  "flex h-10 w-full press items-center rounded-item py-1.5 text-sm font-normal whitespace-nowrap text-ink-secondary ring-sidebar-ring outline-hidden select-none no-touch-callout focus-visible:ring-2",
  {
    variants: {
      variant: {
        raised:
          "gap-1.5 bg-popover ps-2.25 pe-3.5 shadow-raised-row group-data-collapsed/sidebar:h-9 group-data-collapsed/sidebar:bg-transparent group-data-collapsed/sidebar:ps-1.5 group-data-collapsed/sidebar:shadow-none hover:bg-sidebar-accent active:bg-sidebar-accent [&>span]:transition-opacity [&>span]:duration-sidebar [&>span]:ease-spring group-data-collapsed/sidebar:[&>span]:opacity-0 group-data-instant/sidebar:[&>span]:transition-none motion-reduce:[&>span]:transition-none [&>svg]:mx-0.5 [&>svg]:size-icon [&>svg]:shrink-0",
        nav: "gap-1.5 ps-2.25 pe-3.5 group-data-collapsed/sidebar:h-9 group-data-collapsed/sidebar:ps-1.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground [&>span]:transition-opacity [&>span]:duration-sidebar [&>span]:ease-spring group-data-collapsed/sidebar:[&>span]:opacity-0 group-data-instant/sidebar:[&>span]:transition-none motion-reduce:[&>span]:transition-none [&>svg]:mx-0.5 [&>svg]:size-icon [&>svg]:shrink-0",
        account:
          "gap-2 rounded-item px-2 text-base font-medium text-muted-foreground group-data-collapsed/sidebar:size-9 group-data-collapsed/sidebar:gap-0 group-data-collapsed/sidebar:rounded-full group-data-collapsed/sidebar:p-1.25 hover:bg-sidebar-accent hover:text-foreground active:bg-sidebar-accent active:text-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-foreground [&>[data-slot=avatar]]:size-6.5 [&>[data-slot=avatar]]:transition-opacity [&>[data-slot=avatar]]:duration-fast [&>[data-slot=avatar]]:ease-standard hover:[&>[data-slot=avatar]]:opacity-75 [&>[data-slot=avatar]_*]:text-xs [&>span:last-child]:truncate [&>span:last-child]:text-foreground group-data-collapsed/sidebar:[&>span:last-child]:hidden",
        chat: "ps-3 pe-2 group-focus-within/item:pe-9 group-hover/item:pe-9 group-has-data-open/item:pe-9 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground pointer-coarse:pe-9 [&>span]:min-w-0 [&>span]:flex-1 [&>span]:overflow-hidden [&>span]:mask-row-fade",
        more: "ps-3 pe-2 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent",
      },
    },
    defaultVariants: { variant: "chat" },
  }
)

function SidebarRow({
  variant,
  className,
  ...props
}: React.ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof sidebarRowVariants>) {
  return (
    <ButtonPrimitive
      data-slot="sidebar-row"
      className={cn(sidebarRowVariants({ variant }), className)}
      {...props}
    />
  )
}

export {
  Sidebar,
  SidebarDrawer,
  SidebarDrawerContent,
  SidebarDrawerTrigger,
  SidebarGroup,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarRow,
  SidebarRowAction,
  SidebarRowEdit,
  SidebarSearchTrigger,
  SidebarSection,
  SidebarSectionAction,
  SidebarToggle,
  NEW_CHAT_SHORTCUT,
  TOGGLE_SHORTCUT as TOGGLE_SIDEBAR_SHORTCUT,
  useNewChatShortcut,
}
