// The Budget: one month's transactions, opened from the sidebar under Library or from Search's actions. The month lives in the address
// (?month=YYYY-MM) and defaults to the current month in the browser's time zone, which is why the page renders in the browser only.
// Above the list: In, Out and Left over, and Where it went; tapping a category sets ?category= and the list shows just that spending.
// Add shows the new transaction at once and saves it; a failed save takes it back out with an error toast.
import { useState } from "react"
import {
  createFileRoute,
  Link,
  redirect,
  useSearch,
} from "@tanstack/react-router"
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"

import { AddTransactionDialog } from "@/components/budget/add-transaction"
import { Totals, WhereItWent } from "@/components/budget/month-summary"
import { TransactionList } from "@/components/budget/transaction-list"
import { Button } from "@/components/ui/button"
import { createDialogController } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { addBudgetTransaction, getBudget } from "@/lib/budget/functions"
import type { Transaction } from "@/lib/budget/items"
import {
  currentMonth,
  dayOf,
  isMonth,
  monthLabel,
  withAdded,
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
  loader: async ({ context: { month } }) => ({
    month,
    transactions: await getBudget({ data: { month } }),
  }),
  component: Budget,
})

function Budget() {
  const { month, transactions: loaded } = Route.useLoaderData()
  // What this tab added, kept beside what the loader returned: a load that lands before a save does
  // (any router.invalidate) must not take the new row out, and each row is shown once.
  const [added, setAdded] = useState<Transaction[]>([])
  const { data } = useSearch({ from: "/_app" })
  const { category = null } = Route.useSearch()
  const transactions = previewBudget(
    withAdded(loaded, added, month),
    data,
    month
  )
  const summary = summarize(transactions, {
    category,
    today: dayOf(Date.now()),
  })
  const [add] = useState(createDialogController)

  async function save(transaction: Transaction) {
    setAdded((had) => [...had, transaction])
    try {
      await addBudgetTransaction({ data: transaction })
    } catch (error) {
      console.error("Couldn't save the transaction", error)
      setAdded((had) => had.filter((one) => one.id !== transaction.id))
      toast.error("Couldn't save the transaction")
    }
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
              <Button
                variant="ghost"
                size="header"
                aria-label="Previous month"
                render={
                  <Link
                    to="/budget"
                    search={(prev) => ({
                      ...prev,
                      month: stepMonth(month, -1),
                      category: undefined,
                    })}
                  />
                }
              >
                <ChevronLeftIcon aria-hidden />
              </Button>
              <p className="text-sm text-muted-foreground">
                {monthLabel(month)}
              </p>
              <Button
                variant="ghost"
                size="header"
                aria-label="Next month"
                render={
                  <Link
                    to="/budget"
                    search={(prev) => ({
                      ...prev,
                      month: stepMonth(month, 1),
                      category: undefined,
                    })}
                  />
                }
              >
                <ChevronRightIcon aria-hidden />
              </Button>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => void add.open()}>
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
            onAdd={() => void add.open()}
          />
        )}
      </div>
      <AddTransactionDialog controller={add} onAdd={(one) => void save(one)} />
    </main>
  )
}
