// The Budget's Add form: amount, In or Out (Out first), category from the starter list for that kind, date (today) and an optional note.
// A Dialog on a computer, a sheet on a phone; it opens empty each time. Saving hands the transaction to `onAdd` (the page shows it at once and saves it) and closes.
import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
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
  STARTER_CATEGORIES,
  type Kind,
  type Transaction,
} from "@/lib/budget/items"
import { centsOf } from "@/lib/budget/money"
import { dayOf, isDay } from "@/lib/budget/month"

const KIND_NAMES: Record<Kind, string> = { in: "In", out: "Out" }

const isKind = (value: unknown): value is Kind =>
  KINDS.some((kind) => kind === value)

type Problems = { amount?: string; category?: string; day?: string }

export function AddTransactionDialog({
  controller,
  onAdd,
}: {
  controller: DialogController
  onAdd: (transaction: Transaction) => void
}) {
  return (
    <Dialog controller={controller}>
      <DialogContent fit>
        {() => (
          <AddForm
            onAdd={(transaction) => {
              onAdd(transaction)
              void controller.close()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function AddForm({ onAdd }: { onAdd: (transaction: Transaction) => void }) {
  const [kind, setKind] = useState<Kind>("out")
  const [amount, setAmount] = useState<number | null>(null)
  const [category, setCategory] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(() => dayOf(Date.now()))
  const [note, setNote] = useState("")
  const [problems, setProblems] = useState<Problems>({})

  function submit(event: FormEvent) {
    event.preventDefault()
    const cents = centsOf(amount)
    const found: Problems = {
      amount: cents.ok ? undefined : cents.message,
      category: category === null ? "Choose a category." : undefined,
      day: isDay(day) ? undefined : "Enter a date.",
    }
    setProblems(found)
    if (!cents.ok || category === null || !isDay(day)) return
    onAdd({
      id: crypto.randomUUID(),
      kind,
      amount: cents.cents,
      category,
      day,
      note: note.trim() === "" ? null : note.trim(),
      createdAt: Date.now(),
    })
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 pt-3 *:shrink-0 md:pt-5"
    >
      <DialogHeading>Add transaction</DialogHeading>
      <SegmentedControl
        aria-label="In or Out"
        value={kind}
        onValueChange={(next) => {
          if (!isKind(next)) return
          setKind(next)
          if (category !== null && !STARTER_CATEGORIES[next].includes(category))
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
            <ComboboxEmpty>No such category.</ComboboxEmpty>
            <ComboboxOptions>
              {STARTER_CATEGORIES[kind].map((name) => (
                <ComboboxItem key={name} value={name}>
                  {name}
                </ComboboxItem>
              ))}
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
        Add
      </Button>
    </form>
  )
}
