// The Budget's transaction form, for Add and Edit: amount, In or Out (Out first), category (the starters, then the owner's own, or a new name typed in) for that kind, date and an optional note.
// A Dialog on a computer, a sheet on a phone. Add opens empty (date today); Edit opens filled in with the row's own fields and keeps its id and
// createdAt. Saving hands the transaction to `onSave` (the page shows it at once and saves it) and closes.
import { useState, type FormEvent } from "react"
import { PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxCreate,
  ComboboxField,
  ComboboxItem,
  ComboboxLabel,
  ComboboxOptions,
} from "@/components/ui/combobox"
import { DateField } from "@/components/ui/date-picker"
import {
  Dialog,
  DialogContent,
  DialogHeading,
  type DialogController,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NumberInput } from "@/components/ui/number-input"
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control"
import {
  AMOUNT_MAX,
  CATEGORY_MAX,
  KINDS,
  NOTE_MAX,
  categoriesFor,
  type Kind,
  type Transaction,
} from "@/lib/budget/items"
import { centsOf } from "@/lib/budget/money"
import { dayOf, isDay } from "@/lib/budget/month"

const KIND_NAMES: Record<Kind, string> = { in: "In", out: "Out" }

const isKind = (value: unknown): value is Kind =>
  KINDS.some((kind) => kind === value)

type Problems = { amount?: string; category?: string; day?: string }

export function TransactionDialog({
  controller,
  editing,
  used,
  onSave,
}: {
  controller: DialogController
  /** The row being edited, or null to add a new one. */
  editing: Transaction | null
  /** The categories the owner has used, per kind, offered after the starters. */
  used: Record<Kind, string[]>
  onSave: (transaction: Transaction) => void
}) {
  return (
    <Dialog controller={controller}>
      <DialogContent fit>
        {() => (
          <TransactionForm
            editing={editing}
            used={used}
            onSave={(transaction) => {
              onSave(transaction)
              void controller.close()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type Fields = {
  kind: Kind
  amount: number | null
  category: string | null
  day: string | null
  note: string
}

/** The form's fields to start from: the row's own when editing, else empty (date today, Out). */
const startOf = (editing: Transaction | null): Fields => ({
  kind: editing?.kind ?? "out",
  amount: editing === null ? null : editing.amount / 100,
  category: editing?.category ?? null,
  day: editing?.day ?? dayOf(Date.now()),
  note: editing?.note ?? "",
})

/** An edit keeps its row's id and createdAt; an add gets new ones. */
const toTransaction = (
  editing: Transaction | null,
  values: Pick<Transaction, "kind" | "amount" | "category" | "day">,
  note: string
): Transaction => ({
  id: editing?.id ?? crypto.randomUUID(),
  ...values,
  note: note.trim() === "" ? null : note.trim(),
  createdAt: editing?.createdAt ?? Date.now(),
})

/** What's wrong with `fields`, and the transaction to save when nothing is. */
function check(
  fields: Fields,
  editing: Transaction | null
): { problems: Problems; transaction: Transaction | null } {
  const { kind, category, day, note } = fields
  const cents = centsOf(fields.amount)
  const problems: Problems = {
    amount: cents.ok ? undefined : cents.message,
    category: category === null ? "Choose a category." : undefined,
    day: isDay(day) ? undefined : "Enter a date.",
  }
  if (!cents.ok || category === null || !isDay(day))
    return { problems, transaction: null }
  const values = { kind, amount: cents.cents, category, day }
  return { problems, transaction: toTransaction(editing, values, note) }
}

function TransactionForm({
  editing,
  used,
  onSave,
}: {
  editing: Transaction | null
  used: Record<Kind, string[]>
  onSave: (transaction: Transaction) => void
}) {
  const [start] = useState(() => startOf(editing))
  const [kind, setKind] = useState(start.kind)
  const [amount, setAmount] = useState(start.amount)
  const [category, setCategory] = useState(start.category)
  const [day, setDay] = useState(start.day)
  const [note, setNote] = useState(start.note)
  const [problems, setProblems] = useState<Problems>({})
  // The chosen category stays listed (an edited row's own, or a new name just typed) even before it is saved.
  const categories = categoriesFor(
    kind,
    category === null ? used[kind] : [...used[kind], category]
  )

  function submit(event: FormEvent) {
    event.preventDefault()
    const result = check({ kind, amount, category, day, note }, editing)
    setProblems(result.problems)
    if (result.transaction !== null) onSave(result.transaction)
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 pt-3 *:shrink-0 md:pt-5"
    >
      <DialogHeading>
        {editing === null ? "Add transaction" : "Edit transaction"}
      </DialogHeading>
      <SegmentedControl
        aria-label="In or Out"
        value={kind}
        onValueChange={(next) => {
          if (!isKind(next)) return
          setKind(next)
          if (
            category !== null &&
            !categoriesFor(next, used[next]).includes(category)
          )
            setCategory(null)
        }}
      >
        {KINDS.toReversed().map((each) => (
          <SegmentedControlItem key={each} value={each}>
            {KIND_NAMES[each]}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <Field invalid={problems.amount === undefined ? undefined : true}>
        <FieldLabel>Amount</FieldLabel>
        <NumberInput
          locale="en-US"
          placeholder="$0.00"
          format={{ style: "currency", currency: "USD" }}
          min={0}
          max={AMOUNT_MAX / 100}
          step={0.01}
          value={amount}
          onValueChange={setAmount}
        />
        <FieldError match>{problems.amount}</FieldError>
      </Field>
      <Field invalid={problems.category === undefined ? undefined : true}>
        <Combobox
          key={kind}
          value={category}
          onValueChange={(next) => setCategory(next)}
        >
          <ComboboxLabel>Category</ComboboxLabel>
          <ComboboxField
            placeholder="Choose a category…"
            maxLength={CATEGORY_MAX}
          />
          <ComboboxContent>
            <ComboboxOptions>
              {categories.map((name) => (
                <ComboboxItem key={name} value={name}>
                  {name}
                </ComboboxItem>
              ))}
              <ComboboxCreate
                minLength={1}
                onCreate={(query) => setCategory(query.trim())}
              >
                {(state) => (
                  <>
                    <PlusIcon aria-hidden />
                    <span className="shrink-0">Use</span>
                    <span className="min-w-0 truncate font-medium">
                      “{state.query}”
                    </span>
                  </>
                )}
              </ComboboxCreate>
            </ComboboxOptions>
          </ComboboxContent>
        </Combobox>
        <FieldError match>{problems.category}</FieldError>
      </Field>
      <Field invalid={problems.day === undefined ? undefined : true}>
        <FieldLabel>Date</FieldLabel>
        <DateField value={day} onValueChange={setDay} />
        <FieldError match>{problems.day}</FieldError>
      </Field>
      <Field>
        <FieldLabel>Note (optional)</FieldLabel>
        <Input
          variant="box"
          value={note}
          maxLength={NOTE_MAX}
          autoComplete="off"
          placeholder="What was it for…"
          onValueChange={setNote}
        />
      </Field>
      <Button type="submit" variant="primary" className="w-full">
        {editing === null ? "Add" : "Save"}
      </Button>
    </form>
  )
}
