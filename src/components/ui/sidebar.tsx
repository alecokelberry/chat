// The sidebar's parts, named and attributed as shadcn's Sidebar (docs/decisions.md, Dec 23): a column from md (a rail when
// collapsed: data-state="collapsed", data-collapsible="icon") and a ui-sdk Drawer on phones, kept in place of shadcn's Sheet.
// Menu buttons are ui-sdk Buttons rendering the router's link (ui-sdk Button docs, Links), so agents can find and press them.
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
  DrawerOutlet,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/react/drawer"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import { useShortcut } from "@ui-sdk/react/shortcuts"
import { cva, type VariantProps } from "class-variance-authority"

import { Button, buttonVariants } from "@/components/ui/button"
import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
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
      data-state={collapsed ? "collapsed" : "expanded"}
      data-collapsible={collapsed ? "icon" : undefined}
      data-instant={instant || undefined}
      className={cn(
        "group/sidebar hidden w-sidebar shrink-0 flex-col overflow-hidden border-e border-sidebar-border bg-sidebar pl-safe text-sidebar-foreground transition-sidebar data-instant:transition-none data-[collapsible=icon]:w-sidebar-rail motion-reduce:transition-none md:flex",
        className
      )}
      {...props}
    />
  )
}

const TOGGLE_SHORTCUT = "mod+b"

const NEW_CHAT_SHORTCUT = "mod+j"
const TOGGLE_SIDEBAR_SHORTCUT = TOGGLE_SHORTCUT

function useNewChatShortcut(onNewChat: () => void) {
  useShortcut(NEW_CHAT_SHORTCUT, onNewChat, {
    description: "New chat",
    allowInInput: true,
  })
}

function SidebarTrigger({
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
    <div className="flex h-sidebar-header shrink-0 items-center px-3 group-data-[state=expanded]/sidebar:px-4">
      <Tooltip shortcut={TOGGLE_SHORTCUT}>
        <TooltipTrigger
          render={
            <Button
              data-slot="sidebar-trigger"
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
      <div className="ms-1 flex group-data-[collapsible=icon]/sidebar:hidden">
        {children}
      </div>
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

/** The drawer button's glyph: two lines, the top one longer (lucide has no such icon). */
function DrawerGlyph(props: React.ComponentProps<"svg">) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      {...props}
    >
      <path d="M4 9h16M4 15h10" />
    </svg>
  )
}

/** The id of the phone header's end slot, where a page puts its own round button. */
export const HEADER_END = "header-end"

function SidebarDrawerTrigger({
  className,
  ...props
}: React.ComponentProps<typeof DrawerTrigger>) {
  return (
    <DrawerTrigger
      data-slot="sidebar-drawer-trigger"
      aria-label="Open sidebar"
      className={cn(
        buttonVariants({ variant: "glass", size: "glass" }),
        className
      )}
      {...props}
    >
      <DrawerGlyph className="size-icon" />
    </DrawerTrigger>
  )
}

// The page the drawer pushes aside: it slides right by the drawer's width as the sheet opens, following the finger.
function SidebarDrawerOutlet({
  className,
  ...props
}: Omit<React.ComponentProps<typeof DrawerOutlet>, "keyframes">) {
  return (
    <DrawerOutlet
      keyframes={{
        translate: ["0px", "var(--spacing-drawer)"],
        borderStartStartRadius: ["0px", "3rem"],
        borderEndStartRadius: ["0px", "3rem"],
      }}
      className={cn("drawer-pushed", className)}
      {...props}
    />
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
      <DrawerBackdrop data-clear className="fixed inset-0 z-40" />
      <DrawerContent
        className={cn(
          "flex h-full w-drawer flex-col bg-background pt-safe text-sidebar-foreground outline-hidden after:absolute after:inset-y-0 after:right-full after:w-24 after:bg-background [&_[data-sidebar-row]]:h-row-phone [&_[data-sidebar-row]]:text-row",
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

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      data-toast-avoid
      className={cn("mt-auto shrink-0 px-2.5 pb-2", className)}
      {...props}
    />
  )
}

/** The phone drawer's bottom bar: its buttons float over a fade of the list, above the home indicator. Only the buttons take touches, so the list scrolls under the fade. */
function SidebarBar({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-bar"
      data-toast-avoid
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center gap-2.5 bg-linear-to-b from-transparent to-background to-55% px-4 pt-10 pb-bar *:pointer-events-auto",
        className
      )}
      {...props}
    />
  )
}

const groupLabelClass =
  "mx-1 ps-3 pe-3 pt-2.5 pb-1 text-label font-medium text-sidebar-muted select-none"

/** A labelled group of menu rows. */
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
      <h2 id={id} className={groupLabelClass}>
        {label}
      </h2>
      {children}
    </section>
  )
}

/** A group whose label folds it open and shut, with its actions beside the label. */
function SidebarGroupCollapsible({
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
      data-slot="sidebar-group"
      open={open}
      onOpenChange={onOpenChange}
      render={<section aria-labelledby={id} />}
      className="flex flex-col pt-1.5"
    >
      <div className="mx-2.5 flex h-8 items-center">
        <h2 className="flex min-w-0">
          <CollapsibleTrigger
            id={id}
            className="group/section flex h-8 items-center gap-1 rounded-md ps-3 pe-1.5 text-label font-medium text-sidebar-muted ring-sidebar-ring outline-hidden select-none hover:text-sidebar-foreground focus-visible:ring-2"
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

function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu"
      className={cn("flex flex-col gap-px", className)}
      {...props}
    />
  )
}

function SidebarGroupAction({
  className,
  ...props
}: React.ComponentProps<typeof ButtonPrimitive>) {
  return (
    <ButtonPrimitive
      data-slot="sidebar-group-action"
      className={cn(
        "relative flex size-6 press items-center justify-center rounded-md text-sidebar-icon ring-sidebar-ring outline-hidden select-none after:absolute after:-inset-2 hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 active:bg-sidebar-accent data-open:bg-sidebar-accent data-open:text-sidebar-foreground pointer-fine:after:hidden [&>svg]:size-4 [&>svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-item"
      className={cn("group/menu-item relative mx-1", className)}
      {...props}
    />
  )
}

function SidebarMenuAction({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuTrigger>) {
  return (
    <DropdownMenuTrigger
      data-slot="sidebar-menu-action"
      className={cn(
        "absolute end-1.5 top-2 flex size-6 items-center justify-center rounded-md text-sidebar-icon opacity-0 ring-sidebar-ring outline-hidden select-none no-touch-callout group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 after:absolute after:-inset-2 hover:text-sidebar-foreground focus-visible:opacity-100 focus-visible:ring-2 data-open:bg-sidebar-accent data-open:text-sidebar-foreground data-open:opacity-100 pointer-coarse:sr-only pointer-fine:after:hidden pointer-fine:hover:bg-sidebar-accent [&>svg]:size-3.5 [&>svg]:shrink-0",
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
      data-sidebar-row=""
      className={cn(
        "flex h-10 w-full items-center gap-2 rounded-item bg-sidebar-accent ps-3 pe-2 text-sidebar-accent-foreground",
        className
      )}
      {...props}
    />
  )
}

const sidebarMenuButtonVariants = cva(
  "flex h-10 w-full press items-center rounded-item py-1.5 text-sm font-normal whitespace-nowrap text-ink-secondary ring-sidebar-ring outline-hidden select-none no-touch-callout focus-visible:ring-2",
  {
    variants: {
      variant: {
        raised:
          "gap-1.5 bg-popover ps-2.5 pe-3.5 shadow-raised-row group-data-[collapsible=icon]/sidebar:h-9 group-data-[collapsible=icon]/sidebar:bg-transparent group-data-[collapsible=icon]/sidebar:ps-1.5 group-data-[collapsible=icon]/sidebar:shadow-none hover:bg-sidebar-accent active:bg-sidebar-accent [&>span]:transition-opacity [&>span]:duration-sidebar [&>span]:ease-spring group-data-instant/sidebar:[&>span]:transition-none group-data-[collapsible=icon]/sidebar:[&>span]:opacity-0 motion-reduce:[&>span]:transition-none [&>svg]:mx-0.5 [&>svg]:size-icon [&>svg]:shrink-0",
        nav: "gap-1.5 ps-2.5 pe-3.5 group-data-[collapsible=icon]/sidebar:h-9 group-data-[collapsible=icon]/sidebar:ps-1.5 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent aria-[current=true]:bg-sidebar-accent aria-[current=true]:text-sidebar-accent-foreground [&>span]:transition-opacity [&>span]:duration-sidebar [&>span]:ease-spring group-data-instant/sidebar:[&>span]:transition-none group-data-[collapsible=icon]/sidebar:[&>span]:opacity-0 motion-reduce:[&>span]:transition-none [&>svg]:mx-0.5 [&>svg]:size-icon [&>svg]:shrink-0",
        account:
          "gap-2 rounded-item px-3 text-base font-medium text-muted-foreground group-data-[collapsible=icon]/sidebar:size-9 group-data-[collapsible=icon]/sidebar:gap-0 group-data-[collapsible=icon]/sidebar:rounded-full group-data-[collapsible=icon]/sidebar:p-1.25 hover:bg-sidebar-accent hover:text-foreground active:bg-sidebar-accent active:text-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-foreground [&>[data-slot=avatar]]:size-6.5 [&>[data-slot=avatar]]:transition-opacity [&>[data-slot=avatar]]:duration-fast [&>[data-slot=avatar]]:ease-standard hover:[&>[data-slot=avatar]]:opacity-75 [&>[data-slot=avatar]_*]:text-xs [&>span:last-child]:truncate [&>span:last-child]:text-foreground group-data-[collapsible=icon]/sidebar:[&>span:last-child]:hidden",
        chat: "ps-3 pe-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground pointer-fine:group-focus-within/menu-item:pe-9 pointer-fine:group-hover/menu-item:pe-9 pointer-fine:group-has-data-open/menu-item:pe-9 [&>span]:min-w-0 [&>span]:flex-1 [&>span]:overflow-hidden [&>span]:mask-row-fade",
        more: "ps-3 pe-2 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent",
      },
    },
    defaultVariants: { variant: "chat" },
  }
)

function SidebarMenuButton({
  variant,
  className,
  ...props
}: React.ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof sidebarMenuButtonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="sidebar-menu-button"
      // ui-sdk's button writes its own data-slot over the one above, so the drawer's 17px, 44px rows hang on this.
      data-sidebar-row=""
      className={cn(sidebarMenuButtonVariants({ variant }), className)}
      {...props}
    />
  )
}

export {
  Sidebar,
  SidebarDrawer,
  SidebarDrawerContent,
  SidebarDrawerOutlet,
  SidebarDrawerTrigger,
  SidebarBar,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupCollapsible,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRowEdit,
  SidebarSearchTrigger,
  SidebarTrigger,
  NEW_CHAT_SHORTCUT,
  TOGGLE_SIDEBAR_SHORTCUT,
  useNewChatShortcut,
}
