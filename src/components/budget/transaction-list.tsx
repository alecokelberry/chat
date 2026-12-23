// A month's transactions, by day (Today, Yesterday, then dates), newest first: each row shows the note (or the category when there's none), the category beneath a note, and the amount, income with a +.
// Tapping a row edits it; its ⋯ menu has Delete (the page hides the row and offers Undo). An empty month shows one short line and Add.
import { useRef } from "react"
import { EllipsisIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Transaction } from "@/lib/budget/items"
import { formatSigned } from "@/lib/budget/money"
import type { DayGroup } from "@/lib/budget/month"

export function TransactionList({
  groups,
  onAdd,
  onEdit,
  onDelete,
}: {
  groups: readonly DayGroup[]
  onAdd: () => void
  onEdit: (transaction: Transaction) => void
  onDelete: (transaction: Transaction) => void
}) {
  if (groups.length === 0)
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
      {groups.map((group) => (
        <section key={group.day} aria-label={group.label} className="pb-3">
          <h2 className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
            {group.label}
          </h2>
          <ul className="flex flex-col">
            {group.items.map((item) => (
              <TransactionRow
                key={item.id}
                item={item}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

function TransactionRow({
  item,
  onEdit,
  onDelete,
}: {
  item: Transaction
  onEdit: (transaction: Transaction) => void
  onDelete: (transaction: Transaction) => void
}) {
  const title = item.note ?? item.category
  // A deleted row leaves the page, and so the menu's button: focus goes to the page instead of nowhere.
  const deleting = useRef(false)
  return (
    <li className="flex min-h-14 items-center gap-1 ps-0 pe-2">
      <Button
        variant="row"
        size="none"
        className="min-w-0 flex-1 shrink"
        onClick={() => onEdit(item)}
      >
        <span className="sr-only">Edit </span>
        <span className="flex min-w-0 flex-1 flex-col text-start">
          <span className="truncate text-base wrap-anywhere text-foreground">
            {title}
          </span>
          {item.note !== null && (
            <span className="truncate text-sm wrap-anywhere text-muted-foreground">
              {item.category}
            </span>
          )}
        </span>
        <span className="shrink-0 text-base text-foreground tabular-nums">
          {formatSigned(item.amount, item.kind)}
        </span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="header"
              aria-label={`Actions for ${title}`}
            />
          }
        >
          <EllipsisIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          finalFocus={() =>
            deleting.current ? document.getElementById("main") : null
          }
        >
          <DropdownMenuItem
            destructive
            data-agent-confirm="Delete this transaction"
            onSelect={() => {
              deleting.current = true
              onDelete(item)
            }}
          >
            <Trash2Icon aria-hidden />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
