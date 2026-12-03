// A month's transactions, by day (Today, Yesterday, then dates), newest first: each row shows the note (or the category when there's none), the category beneath a note, and the amount, income with a +.
// An empty month shows one short line and Add.
import { PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { Transaction } from "@/lib/budget/items"
import { formatSigned } from "@/lib/budget/money"
import { groupByCalendarDay } from "@/lib/budget/month"

export function TransactionList({
  transactions,
  today,
  onAdd,
}: {
  transactions: readonly Transaction[]
  today: string
  onAdd: () => void
}) {
  if (transactions.length === 0)
    return (
      <div className="mx-3 flex flex-col items-start gap-3 rounded-xl border border-border px-4 py-3">
        <p className="text-base text-muted-foreground">
          Nothing logged this month.
        </p>
        <Button variant="outline" size="sm" onClick={onAdd}>
          <PlusIcon aria-hidden data-icon="inline-start" />
          Add
        </Button>
      </div>
    )
  return (
    <>
      {groupByCalendarDay(transactions, today).map((group) => (
        <section key={group.day} aria-label={group.label} className="pb-3">
          <h2 className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
            {group.label}
          </h2>
          <ul className="flex flex-col">
            {group.items.map((item) => (
              <li
                key={item.id}
                className="flex min-h-14 items-center gap-3 px-3 py-2"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base wrap-anywhere">
                    {item.note ?? item.category}
                  </span>
                  {item.note !== null && (
                    <span className="truncate text-sm wrap-anywhere text-muted-foreground">
                      {item.category}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-base tabular-nums">
                  {formatSigned(item.amount, item.kind)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
