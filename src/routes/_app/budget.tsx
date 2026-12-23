// The Budget: one month's transactions, opened from the sidebar under Library or from Search's actions. The month lives in the address
// (?month=YYYY-MM) and defaults to the current month in the browser's time zone, which is why the page renders in the browser only.
// Above the list: In, Out and Left over, and Where it went; tapping a category sets ?category= and the list shows just that spending.
// Add and Edit show the change at once and save it (a transition); a failed save takes it back out with an error toast. Delete hides the row and
// offers Undo (useUndoDelete): the server delete runs only when the toast closes without Undo (as deleting a chat does).
import { startTransition, useOptimistic, useState } from "react"
import {
  createFileRoute,
  Link,
  redirect,
  useRouter,
  useSearch,
} from "@tanstack/react-router"
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"

import { TransactionDialog } from "@/components/budget/transaction-dialog"
import { Totals, WhereItWent } from "@/components/budget/month-summary"
import { TransactionList } from "@/components/budget/transaction-list"
import { Button } from "@/components/ui/button"
import { createDialogController } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { useUndoDelete } from "@/components/ui/undo-delete"
import {
  addBudgetTransaction,
  deleteBudgetTransaction,
  getBudget,
  getBudgetCategories,
  updateBudgetTransaction,
} from "@/lib/budget/functions"
import type { Transaction } from "@/lib/budget/items"
import {
  currentMonth,
  dayOf,
  isMonth,
  monthLabel,
  withSaved,
} from "@/lib/budget/month"
import { stepMonth, summarize } from "@/lib/budget/summary"
import { previewBudget } from "@/lib/dev/worst-case"
import { pageTitle } from "@/lib/utils"

export const Route = createFileRoute("/_app/budget")({
  ssr: false,
  head: () => ({ meta: [{ title: pageTitle("Budget") }] }),
  validateSearch: (
    search: Record<string, unknown>
  ): { month?: string; category?: string } => ({
    month: isMonth(search.month) ? search.month : undefined,
    category:
      typeof search.category === "string" && search.category !== ""
        ? search.category
        : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.month === undefined)
      throw redirect({
        to: "/budget",
        search: (prev) => ({ ...prev, month: currentMonth(Date.now()) }),
        replace: true,
      })
    return { month: search.month }
  },
  loaderDeps: ({ search }) => ({ month: search.month }),
  loader: async ({ context: { month } }) => {
    const [transactions, used] = await Promise.all([
      getBudget({ data: { month } }),
      getBudgetCategories(),
    ])
    return { month, transactions, used }
  },
  component: Budget,
})

function Budget() {
  const { month, transactions: loaded, used } = Route.useLoaderData()
  const { data } = useSearch({ from: "/_app" })
  const { category = null } = Route.useSearch()
  const router = useRouter()
  const { hidden, remove } = useUndoDelete({
    message: "Transaction deleted",
    failed: "Couldn't delete the transaction",
    run: (id) => deleteBudgetTransaction({ data: { id } }),
  })
  const [shown, show] = useOptimistic(
    loaded,
    (rows: Transaction[], saved: Transaction) => withSaved(rows, saved, month)
  )
  const transactions = previewBudget(
    shown.filter((one) => !hidden.has(one.id)),
    data,
    month
  )
  const summary = summarize(transactions, {
    category,
    today: dayOf(Date.now()),
  })
  // The categories the server knows plus those of the rows shown, so a category saved in this tab is offered at once.
  const usedNow = {
    in: [...used.in],
    out: [...used.out],
  }
  for (const one of shown) usedNow[one.kind].push(one.category)
  const [form] = useState(createDialogController)
  const [editing, setEditing] = useState<Transaction | null>(null)

  function openForm(row: Transaction | null) {
    setEditing(row)
    void form.open()
  }

  // The change shows while the transition runs (write, then reload); React drops it once the load has landed, or at once if the write fails.
  function save(transaction: Transaction) {
    const write =
      editing !== null ? updateBudgetTransaction : addBudgetTransaction
    startTransition(async () => {
      show(transaction)
      try {
        await write({ data: transaction })
      } catch {
        toast.error("Couldn't save the transaction")
        return
      }
      await router.invalidate({ sync: true })
    })
  }

  return (
    <main
      id="main"
      tabIndex={-1}
      className="min-h-0 flex-1 overflow-y-auto px-3 pb-safe outline-hidden md:px-6"
    >
      <div className="mx-auto w-full max-w-composer pt-2 md:pt-12">
        <div className="flex items-start justify-between gap-3 px-3 pb-4">
          <div className="flex min-w-0 flex-col">
            <h1 className="text-base font-medium">Budget</h1>
            <div className="flex items-center gap-1">
              <MonthStep month={month} by={-1} />
              <p className="text-sm text-muted-foreground">
                {monthLabel(month)}
              </p>
              <MonthStep month={month} by={1} />
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => openForm(null)}>
            <PlusIcon aria-hidden data-icon="inline-start" />
            Add
          </Button>
        </div>
        <Totals summary={summary} />
        <WhereItWent breakdown={summary.breakdown} category={category} />
        {category !== null && (
          <div className="flex items-center justify-between gap-3 px-3 pb-2">
            <p className="min-w-0 truncate text-sm text-muted-foreground">
              Only {category}
            </p>
            <Button
              variant="outline"
              size="sm"
              render={
                <Link
                  to="/budget"
                  search={(prev) => ({ ...prev, category: undefined })}
                />
              }
            >
              Show all
            </Button>
          </div>
        )}
        {category !== null && summary.groups.length === 0 ? (
          <p className="px-3 text-base text-muted-foreground">
            Nothing in {category} this month.
          </p>
        ) : (
          <TransactionList
            groups={summary.groups}
            onAdd={() => openForm(null)}
            onEdit={openForm}
            onDelete={({ id }) => remove(id)}
          />
        )}
      </div>
      <TransactionDialog
        controller={form}
        editing={editing}
        used={usedNow}
        onSave={save}
      />
    </main>
  )
}

function MonthStep({ month, by }: { month: string; by: -1 | 1 }) {
  const Icon = by < 0 ? ChevronLeftIcon : ChevronRightIcon
  return (
    <Button
      variant="ghost"
      size="header"
      aria-label={by < 0 ? "Previous month" : "Next month"}
      render={
        <Link
          to="/budget"
          search={(prev) => ({
            ...prev,
            month: stepMonth(month, by),
            category: undefined,
          })}
        />
      }
    >
      <Icon aria-hidden />
    </Button>
  )
}
