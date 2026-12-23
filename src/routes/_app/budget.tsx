// The Budget: one month's transactions, opened from the sidebar under Library or from Search's actions. The month lives in the address
// (?month=YYYY-MM) and defaults to the current month in the browser's time zone, which is why the page renders in the browser only.
// Above the list: In, Out and Left over, and Where it went; tapping a category sets ?category= and the list shows just that spending.
// Add and Edit show the change at once and save it; a failed save takes it back out with an error toast. Delete hides the row and offers Undo:
// the server delete runs only when the toast closes without Undo (as deleting a chat does).
import { useState } from "react"
import {
  createFileRoute,
  Link,
  redirect,
  useSearch,
} from "@tanstack/react-router"
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"

import { TransactionDialog } from "@/components/budget/transaction-dialog"
import { Totals, WhereItWent } from "@/components/budget/month-summary"
import { TransactionList } from "@/components/budget/transaction-list"
import { Button } from "@/components/ui/button"
import { createDialogController } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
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
  withChanges,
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
  // What this tab changed, kept beside what the loader returned: a load that lands before a save does
  // (any router.invalidate) must not undo it, and each row is shown once.
  const [saved, setSaved] = useState<Transaction[]>([])
  const [deleted, setDeleted] = useState<string[]>([])
  const { data } = useSearch({ from: "/_app" })
  const { category = null } = Route.useSearch()
  const transactions = previewBudget(
    withChanges(loaded, { saved, deleted }, month),
    data,
    month
  )
  const summary = summarize(transactions, {
    category,
    today: dayOf(Date.now()),
  })
  // The categories the server knows plus those this tab just saved, so a new one is offered at once.
  const usedNow = {
    in: [
      ...used.in,
      ...saved.filter((one) => one.kind === "in").map((one) => one.category),
    ],
    out: [
      ...used.out,
      ...saved.filter((one) => one.kind === "out").map((one) => one.category),
    ],
  }
  const [form] = useState(createDialogController)
  const [editing, setEditing] = useState<Transaction | null>(null)

  function openForm(row: Transaction | null) {
    setEditing(row)
    void form.open()
  }

  async function save(transaction: Transaction) {
    const edit = editing !== null
    setSaved((had) => [...had, transaction])
    try {
      await (edit ? updateBudgetTransaction : addBudgetTransaction)({
        data: transaction,
      })
    } catch (error) {
      console.error("Couldn't save the transaction", error)
      setSaved((had) => had.filter((one) => one !== transaction))
      toast.error("Couldn't save the transaction")
    }
  }

  function remove({ id }: Transaction) {
    const hide = (hidden: boolean) =>
      setDeleted((had) =>
        hidden ? [...had, id] : had.filter((one) => one !== id)
      )
    hide(true)
    let undone = false
    toast("Transaction deleted", {
      action: {
        label: "Undo",
        onAction: () => {
          undone = true
          hide(false)
        },
      },
      onDismiss: () => {
        if (undone) return
        void (async () => {
          try {
            await deleteBudgetTransaction({ data: { id } })
          } catch (error) {
            console.error("Couldn't delete the transaction", error)
            hide(false)
            toast.error("Couldn't delete the transaction")
          }
        })()
      },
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
            onDelete={remove}
          />
        )}
      </div>
      <TransactionDialog
        controller={form}
        editing={editing}
        used={usedNow}
        onSave={(one) => void save(one)}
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
