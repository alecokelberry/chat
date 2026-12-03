// The Budget: one month's transactions, opened from the sidebar under Library or from Search's actions. The month lives in the address
// (?month=YYYY-MM) and defaults to the current month in the browser's time zone, which is why the page renders in the browser only.
// Add shows the new transaction at once and saves it; a failed save takes it back out with an error toast.
import { useState } from "react"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import { AddTransactionDialog } from "@/components/budget/add-transaction"
import { TransactionList } from "@/components/budget/transaction-list"
import { Button } from "@/components/ui/button"
import { createDialogController } from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { addBudgetTransaction, getBudget } from "@/lib/chat/list"
import type { Transaction } from "@/lib/budget/items"
import {
  currentMonth,
  dayOf,
  isMonth,
  monthLabel,
  withAdded,
} from "@/lib/budget/month"
import { pageTitle } from "@/lib/utils"

export const Route = createFileRoute("/_app/budget")({
  ssr: false,
  head: () => ({ meta: [{ title: pageTitle("Budget") }] }),
  validateSearch: (search: Record<string, unknown>) => ({
    month: isMonth(search.month) ? search.month : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.month === undefined)
      throw redirect({
        to: "/budget",
        search: (prev) => ({ ...prev, month: currentMonth(Date.now()) }),
        replace: true,
      })
  },
  loaderDeps: ({ search }) => ({ month: search.month }),
  loader: async ({ deps }) => {
    const month = deps.month ?? currentMonth(Date.now())
    return { month, transactions: await getBudget({ data: { month } }) }
  },
  component: Budget,
})

function Budget() {
  const { month, transactions: loaded } = Route.useLoaderData()
  // What this tab added, kept beside what the loader returned: a load that lands before a save does
  // (any router.invalidate) must not take the new row out, and each row is shown once.
  const [added, setAdded] = useState<Transaction[]>([])
  const transactions = withAdded(loaded, added, month)
  const [add] = useState(createDialogController)

  async function save(transaction: Transaction) {
    setAdded((had) => [...had, transaction])
    try {
      await addBudgetTransaction({
        data: {
          id: transaction.id,
          kind: transaction.kind,
          amount: transaction.amount,
          category: transaction.category,
          day: transaction.day,
          note: transaction.note ?? "",
        },
      })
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
            <p className="text-sm text-muted-foreground">{monthLabel(month)}</p>
          </div>
          <Button variant="primary" size="sm" onClick={() => void add.open()}>
            <PlusIcon aria-hidden data-icon="inline-start" />
            Add
          </Button>
        </div>
        <TransactionList
          transactions={transactions}
          today={dayOf(Date.now())}
          onAdd={() => void add.open()}
        />
      </div>
      <AddTransactionDialog controller={add} onAdd={(one) => void save(one)} />
    </main>
  )
}
