// Settings' look (the window is src/components/settings/settings-window.tsx): one page, a title that stays put above a scrolling list of headed groups of Cards of Items.
import * as React from "react"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"

import { Card } from "@/components/ui/card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
import { cn } from "@/lib/utils"

function SettingsLayout({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)} {...props} />
  )
}

function SettingsHeader({
  className,
  children,
  ...props
}: React.ComponentProps<"header">) {
  return (
    <header
      className={cn(
        "flex shrink-0 flex-col gap-2 px-4 pb-3 md:px-6",
        className
      )}
      {...props}
    >
      {children}
    </header>
  )
}

function SettingsScroll({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-4 pt-2 pb-8 md:px-6",
        className
      )}
      {...props}
    />
  )
}

/** A headed group of settings; `id` lets Settings open scrolled to it. */
function SettingsGroup({
  id,
  title,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & { title: string }) {
  const heading = React.useId()
  return (
    <section
      id={id}
      aria-labelledby={heading}
      className={cn("flex scroll-mt-2 flex-col gap-2", className)}
      {...props}
    >
      <h2 id={heading} className="px-1 text-sm text-muted-foreground">
        {title}
      </h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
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
  SettingsGroup,
  SettingsHeader,
  SettingsLayout,
  SettingsRow,
  SettingsScroll,
}
