// Tabs: shadcn's ui-sdk tabs, a list of triggers and the panel they show. Library uses the router's link as a trigger (`render`) so the address holds the choice; Settings runs them vertically as its nav.
import type * as React from "react"
import * as TabsPrimitive from "@ui-sdk/react/tabs"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Tabs>) {
  return (
    <TabsPrimitive.Tabs
      orientation={orientation}
      className={cn(
        "group/tabs flex data-[orientation=horizontal]:flex-col",
        className
      )}
      {...props}
    />
  )
}

function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsList>) {
  return (
    <TabsPrimitive.TabsList
      data-slot="tabs-list"
      className={cn(
        "group/tabs-list inline-flex w-fit items-center justify-center gap-1 text-muted-foreground group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col",
        className
      )}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsTab>) {
  return (
    <TabsPrimitive.TabsTab
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex h-8 press items-center justify-center gap-2 rounded-full px-3 text-sm whitespace-nowrap text-muted-foreground outline-hidden select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 aria-selected:bg-secondary aria-selected:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsPanel>) {
  return (
    <TabsPrimitive.TabsPanel
      data-slot="tabs-content"
      className={cn(
        "flex-1 rounded-xl outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
      {...props}
    />
  )
}

export { Tabs, TabsContent, TabsList, TabsTrigger }
