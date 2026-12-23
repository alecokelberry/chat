// The month's summary on the Budget page: the In, Out and Left over totals (a minus sign when Left over is negative, no alarm color),
// and Where it went: spending categories biggest first, each a link that filters the list to it (?category=) with its amount, its share of
// the month's spending and a thin Meter. Income stays out of it.
import { Link } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { Meter } from "@/components/ui/meter"
import { formatMoney } from "@/lib/budget/money"
import { formatShare, type Spending, type Summary } from "@/lib/budget/summary"

export function Totals({
  summary,
}: {
  summary: Pick<Summary, "income" | "spent" | "leftOver">
}) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 px-3 pb-6 md:grid-cols-3">
      <Total label="In" cents={summary.income} />
      <Total label="Out" cents={summary.spent} />
      <Total
        label="Left over"
        cents={summary.leftOver}
        className="col-span-2 md:col-span-1"
      />
    </dl>
  )
}

function Total({
  label,
  cents,
  className,
}: {
  label: string
  cents: number
  className?: string
}) {
  return (
    <div className={className}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl wrap-anywhere tabular-nums">
        {formatMoney(cents)}
      </dd>
    </div>
  )
}

export function WhereItWent({
  breakdown,
  category,
}: {
  breakdown: readonly Spending[]
  category: string | null
}) {
  if (breakdown.length === 0) return null
  return (
    <section aria-labelledby="where-it-went" className="pb-6">
      <h2 id="where-it-went" className="px-3 pb-1 text-base font-medium">
        Where it went
      </h2>
      <ul className="flex flex-col">
        {breakdown.map((one) => (
          <li key={one.category} className="flex flex-col gap-1.5 pb-2">
            <Button
              variant="row"
              size="none"
              aria-current={one.category === category ? "true" : undefined}
              render={
                <Link
                  to="/budget"
                  search={(prev) => ({ ...prev, category: one.category })}
                />
              }
            >
              <span className="min-w-0 flex-1 truncate text-base">
                {one.category}
              </span>
              <span className="shrink-0 text-base tabular-nums">
                {formatMoney(one.amount)}
              </span>
              <span className="w-10 shrink-0 text-end text-sm text-muted-foreground tabular-nums">
                {formatShare(one.share)}
              </span>
            </Button>
            <div className="px-3">
              <Meter
                value={one.share * 100}
                aria-label={`${one.category}: share of the month's spending`}
                format={(value) => formatShare(value / 100)}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
