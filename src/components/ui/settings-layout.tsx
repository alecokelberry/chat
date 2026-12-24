// Settings' look (the window is src/components/settings/settings-window.tsx): a left nav of Tabs and the section's page of Cards of Items.
// Below md the nav and the page take turns in the sheet: `page` on SettingsLayout shows the page, with a back button.
import type * as React from "react"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { InputClear, InputGroup } from "@ui-sdk/react/input"
import { TabsTabIcon } from "@ui-sdk/react/tabs"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

function SettingsLayout({
  page,
  className,
  ...props
}: React.ComponentProps<typeof Tabs> & { page: boolean }) {
  return (
    <Tabs
      orientation="vertical"
      data-page={page ? "" : undefined}
      className={cn(
        "group/settings flex min-h-0 flex-1 md:flex-row",
        className
      )}
      {...props}
    />
  )
}

function SettingsNav({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="settings-nav"
      className={cn(
        "flex min-h-0 w-full flex-col gap-2 p-2.5 group-data-page/settings:max-md:hidden md:w-sidebar md:shrink-0 md:border-e md:border-sidebar-border",
        className
      )}
      {...props}
    />
  )
}

function SettingsSearch(props: React.ComponentProps<typeof Input>) {
  return (
    <InputGroup
      data-slot="settings-search"
      className="flex h-9 shrink-0 cursor-text items-center gap-2 rounded-lg border border-border bg-secondary ps-3 pe-1.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring [&>svg]:size-4 [&>svg]:shrink-0"
    >
      <SearchIcon aria-hidden />
      <Input
        type="search"
        autoComplete="off"
        className="[&::-webkit-search-cancel-button]:hidden"
        {...props}
      />
      <InputClear
        aria-label="Clear search"
        className="relative flex size-6 shrink-0 items-center justify-center rounded-full outline-hidden not-data-filled:hidden after:absolute after:-inset-1 hover:bg-secondary-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:-inset-2 [&>svg]:size-3.5"
      >
        <XIcon aria-hidden />
      </InputClear>
    </InputGroup>
  )
}

function SettingsNavList({
  className,
  ...props
}: React.ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      className={cn(
        "min-h-0 w-full items-stretch justify-start gap-px overflow-y-auto",
        className
      )}
      {...props}
    />
  )
}

function SettingsNavItem({
  icon,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<typeof TabsTrigger>, "children"> & {
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <TabsTrigger
      className={cn(
        "h-10 w-full shrink-0 justify-start rounded-item bg-transparent text-start text-base text-ink-secondary ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent aria-selected:bg-transparent aria-selected:text-ink-secondary md:aria-selected:bg-sidebar-accent md:aria-selected:text-sidebar-accent-foreground [&_svg]:size-icon",
        className
      )}
      {...props}
    >
      <TabsTabIcon>{icon}</TabsTabIcon>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <ChevronRightIcon aria-hidden className="text-sidebar-icon md:hidden" />
    </TabsTrigger>
  )
}

function SettingsNavEmpty({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("px-3 py-2.5 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function SettingsPage({
  title,
  onBack,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof TabsContent>, "children"> & {
  children: React.ReactNode
  title: string
  onBack: () => void
}) {
  return (
    <TabsContent
      className={cn(
        "min-h-0 overflow-y-auto rounded-none px-4 pb-6 focus-visible:ring-0 not-group-data-page/settings:max-md:hidden md:px-6",
        className
      )}
      {...props}
    >
      <div className="flex h-14 items-center gap-1 md:h-16">
        <Button
          size="header"
          aria-label="Back to settings"
          className="-ms-1.5 md:hidden"
          onClick={onBack}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <h2 className="truncate text-2xl">{title}</h2>
      </div>
      <div className="flex flex-col gap-6">{children}</div>
    </TabsContent>
  )
}

function SettingsCard({
  label,
  className,
  children,
  ...props
}: React.ComponentProps<"section"> & { label?: string }) {
  return (
    <section
      data-slot="settings-card"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    >
      {label !== undefined && (
        <h3 className="px-3 text-sm text-muted-foreground">{label}</h3>
      )}
      <Card>{children}</Card>
    </section>
  )
}

const ROW =
  "min-h-16 flex-nowrap gap-3 rounded-none border-0 px-4 py-3 not-first:border-t not-first:border-border"
const ROW_TEXT = "min-w-0 gap-0"
const ROW_TITLE =
  "block w-auto max-w-full truncate text-base leading-6 font-normal text-foreground"
const ROW_DESCRIPTION = "line-clamp-none truncate text-sm leading-5"

function SettingsRow({
  name,
  description,
  leading,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Item>, "children"> & {
  name: React.ReactNode
  description?: React.ReactNode
  leading?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <Item className={cn(ROW, className)} {...props}>
      {leading !== undefined && (
        <ItemMedia className="group-has-data-[slot=item-description]/item:translate-y-0 group-has-data-[slot=item-description]/item:self-center">
          {leading}
        </ItemMedia>
      )}
      <ItemContent className={ROW_TEXT}>
        <ItemTitle className={ROW_TITLE}>{name}</ItemTitle>
        {description !== undefined && (
          <ItemDescription className={ROW_DESCRIPTION}>
            {description}
          </ItemDescription>
        )}
      </ItemContent>
      {children !== undefined && <ItemActions>{children}</ItemActions>}
    </Item>
  )
}

function SettingsField({
  name,
  description,
  stacked = false,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Field>, "name" | "children"> & {
  children: React.ReactNode
  name: React.ReactNode
  description?: React.ReactNode
  stacked?: boolean
}) {
  return (
    <Field
      data-slot="settings-row"
      className={cn(
        "flex min-h-16 items-center gap-3 px-4 py-3 not-first:border-t not-first:border-border",
        stacked && "flex-col items-stretch gap-2",
        className
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <FieldLabel className="text-base text-foreground">{name}</FieldLabel>
        {description !== undefined && (
          <FieldDescription className="text-sm text-muted-foreground">
            {description}
          </FieldDescription>
        )}
      </div>
      {children}
    </Field>
  )
}

export {
  SettingsCard,
  SettingsField,
  SettingsLayout,
  SettingsNav,
  SettingsNavEmpty,
  SettingsNavItem,
  SettingsNavList,
  SettingsPage,
  SettingsRow,
  SettingsSearch,
}
