// Usage's look (Settings › Usage): the total, a tall segmented bar (dataviz skill) and a legend that doubles as the table view.
// Forced colors strips fills, so each block and dot also gets a border; colors are the chart tokens in src/styles/app.css, by fixed slot.
import type * as React from "react"

import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item"
import { cn } from "@/lib/utils"

declare module "react" {
  interface CSSProperties {
    "--share"?: number
  }
}

/** The fill for each slot, as whole class names so Tailwind finds them. */
const FILLS = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
] as const

const fillOf = (slot: number) => FILLS[(slot - 1) % FILLS.length]

export const SHARE_INSIDE_MIN = 12

function UsageSummary({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="usage-summary"
      className={cn("flex flex-col gap-4 p-4", className)}
      {...props}
    />
  )
}

function UsageTotal({
  value,
  unit,
  detail,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  value: React.ReactNode
  unit: React.ReactNode
  detail?: React.ReactNode
}) {
  return (
    <div
      data-slot="usage-total"
      className={cn("flex flex-col gap-0.5", className)}
      {...props}
    >
      <p className="flex items-baseline gap-1.5">
        <span className="text-3xl font-medium text-foreground">{value}</span>
        <span className="text-base text-muted-foreground">{unit}</span>
      </p>
      {detail !== undefined && (
        <p className="text-sm text-muted-foreground">{detail}</p>
      )}
    </div>
  )
}

type UsageBarPart = {
  key: string
  slot: number
  amount: number
  percent: number
}

function UsageBar({
  parts,
  className,
  ...props
}: React.ComponentProps<"div"> & { parts: readonly UsageBarPart[] }) {
  return (
    <div
      data-slot="usage-bar"
      role="img"
      className={cn("flex h-7 w-full gap-0.5", className)}
      {...props}
    >
      {parts.length === 0 ? (
        <div className="flex-1 rounded-sm bg-secondary" />
      ) : (
        parts.map((part) => (
          <div
            key={part.key}
            data-part={part.key}
            className={cn(
              "flex min-w-1 grow-(--share) basis-0 items-center rounded-sm ps-2 text-xs font-medium text-chart-ink tabular-nums forced-colors:border",
              fillOf(part.slot)
            )}
            style={{ "--share": part.amount }}
          >
            {part.percent >= SHARE_INSIDE_MIN && `${part.percent}%`}
          </div>
        ))
      )}
    </div>
  )
}

function UsageLegend({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="usage-legend"
      className={cn("flex flex-col", className)}
      {...props}
    />
  )
}

function UsageLegendItem({
  series,
  name,
  share,
  detail,
  value,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Item>, "children"> & {
  series: number
  name: React.ReactNode
  share?: React.ReactNode
  detail?: React.ReactNode
  value: React.ReactNode
}) {
  return (
    <Item
      render={<li />}
      data-slot="usage-legend-item"
      className={cn(
        "min-h-16 flex-nowrap gap-3 rounded-none border-0 border-t border-border px-4 py-3",
        className
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          "size-2.5 shrink-0 rounded-full forced-colors:border",
          fillOf(series)
        )}
      />
      <ItemContent className="min-w-0 gap-0">
        <ItemTitle className="block w-auto max-w-full truncate text-base leading-6 font-normal text-foreground">
          {name}
          {share !== undefined && (
            <span className="text-muted-foreground"> · {share}</span>
          )}
        </ItemTitle>
        {detail !== undefined && (
          <ItemDescription className="line-clamp-none truncate text-sm leading-5">
            {detail}
          </ItemDescription>
        )}
      </ItemContent>
      <ItemActions className="shrink-0 text-sm text-foreground tabular-nums">
        {value}
      </ItemActions>
    </Item>
  )
}

export { UsageSummary, UsageTotal, UsageBar, UsageLegend, UsageLegendItem }
