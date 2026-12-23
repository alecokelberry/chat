import type { Locator, Page } from "@playwright/test"

import { expect, settled, sidebar, signInAsDev, test, unique } from "./session"

// The Budget (src/routes/_app/budget.tsx): Budget under Library (and in Search's actions) opens the
// current month, its month in the address. Add opens a form (a Dialog on a computer, a sheet on a phone)
// and the new transaction shows at once under its day, an income with a +; a failed save takes it back out
// with an error toast; a transaction dated in another month lands in that month; none of it reaches Search.

const main = (page: Page) => page.getByRole("main")
const form = (page: Page) =>
  page.getByRole("dialog", { name: "Add transaction" })

async function openBudget(page: Page) {
  await sidebar(page).getByRole("link", { name: "Budget" }).click()
  await expect(page).toHaveURL(/\/budget\?month=\d{4}-\d{2}$/)
  await expect(
    main(page).getByRole("heading", { name: "Budget" })
  ).toBeVisible()
}

async function fill(
  page: Page,
  fields: {
    kind?: "In" | "Out"
    amount: string
    category: string
    day?: string
    note?: string
  }
) {
  await page.getByRole("button", { name: "Add", exact: true }).first().click()
  const dialog = form(page)
  await expect(dialog).toBeVisible()
  if (fields.kind !== undefined)
    await dialog.getByRole("radio", { name: fields.kind }).click()
  await dialog.getByRole("textbox", { name: "Amount" }).fill(fields.amount)
  await dialog.getByRole("combobox", { name: "Category" }).click()
  await page.getByRole("option", { name: fields.category, exact: true }).click()
  if (fields.day !== undefined)
    await dialog.getByRole("textbox", { name: "Date" }).fill(fields.day)
  if (fields.note !== undefined)
    await dialog
      .getByRole("textbox", { name: "Note (optional)" })
      .fill(fields.note)
  return dialog
}

const rowOf = (page: Page, text: string): Locator =>
  main(page).getByRole("listitem").filter({ hasText: text })

/** The toasts showing, not the ones on their way out. */
const toasts = (page: Page) =>
  page
    .getByRole("region", { name: "Notifications" })
    .locator("[data-slot=toast]:not([data-ending-style])")

/** Adds an expense in `category` with `note`, on `day` when given, from a computer's Add form. */
async function addExpense(
  page: Page,
  note: string,
  amount: string,
  category = "Groceries",
  day?: string
) {
  const dialog = await fill(page, { amount, category, note, day })
  await dialog.getByRole("button", { name: "Add", exact: true }).click()
  await expect(form(page)).toBeHidden()
  await expect(rowOf(page, note)).toBeVisible()
}

const editForm = (page: Page) =>
  page.getByRole("dialog", { name: "Edit transaction" })

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("an expense and an income appear at once under Today, the income with a +", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openBudget(page)
    const spent = unique("Milk")
    const earned = unique("Pay")

    const expense = await fill(page, {
      amount: "12.50",
      category: "Groceries",
      note: spent,
    })
    await expense.getByRole("button", { name: "Add", exact: true }).click()
    await expect(form(page)).toBeHidden()
    const today = main(page).getByRole("region", { name: "Today" })
    await expect(
      today.getByRole("listitem").filter({ hasText: spent })
    ).toContainText("$12.50")
    await expect(rowOf(page, spent)).toContainText("Groceries")
    await expect(rowOf(page, spent)).not.toContainText("+")

    const income = await fill(page, {
      kind: "In",
      amount: "2000",
      category: "Paycheck",
      note: earned,
    })
    await income.getByRole("button", { name: "Add", exact: true }).click()
    await expect(rowOf(page, earned)).toContainText("+$2,000.00")
    await expect(
      today.getByRole("listitem").filter({ hasText: /\$/ }).first()
    ).toContainText(earned)

    // Newest first, and still there after a reload.
    await page.reload()
    await expect(rowOf(page, earned)).toBeVisible()
    await expect(rowOf(page, spent)).toBeVisible()
  })

  test("a row without a note shows its category", async ({ page }) => {
    await signInAsDev(page)
    await openBudget(page)
    const dialog = await fill(page, { amount: "3.07", category: "Fun" })
    await dialog.getByRole("button", { name: "Add", exact: true }).click()
    await expect(rowOf(page, "$3.07").first()).toContainText("Fun")
  })

  test("a zero, empty or missing field is refused with a plain message", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openBudget(page)
    await page.getByRole("button", { name: "Add", exact: true }).first().click()
    const dialog = form(page)
    await dialog.getByRole("button", { name: "Add", exact: true }).click()
    await expect(dialog.getByText("Enter an amount.")).toBeVisible()
    await expect(dialog.getByText("Choose a category.")).toBeVisible()
    // An invalid field rings like a focused one, not only its message.
    await expect(
      dialog.getByRole("textbox", { name: "Amount" })
    ).toHaveAttribute("aria-invalid", "true")
    await expect(
      dialog.getByRole("combobox", { name: "Category" })
    ).toHaveAttribute("aria-invalid", "true")
    await dialog.getByRole("textbox", { name: "Amount" }).fill("0")
    await dialog.getByRole("button", { name: "Add", exact: true }).click()
    await expect(dialog.getByText("Enter an amount above $0.00.")).toBeVisible()
    await expect(dialog).toBeVisible()
  })

  test("the category list switches with In and Out", async ({ page }) => {
    await signInAsDev(page)
    await openBudget(page)
    await page.getByRole("button", { name: "Add", exact: true }).first().click()
    const dialog = form(page)
    await dialog.getByRole("combobox", { name: "Category" }).click()
    await expect(page.getByRole("option", { name: "Dining" })).toBeVisible()
    await expect(page.getByRole("option", { name: "Paycheck" })).toHaveCount(0)
    await page.keyboard.press("Escape")
    await dialog.getByRole("radio", { name: "In" }).click()
    await dialog.getByRole("combobox", { name: "Category" }).click()
    await expect(page.getByRole("option", { name: "Paycheck" })).toBeVisible()
    await expect(page.getByRole("option", { name: "Dining" })).toHaveCount(0)
  })

  test("a new category typed in the picker is saved and offered next time for the same kind only", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openBudget(page)
    const name = unique("Pets")
    const note = unique("Kibble")
    await page.getByRole("button", { name: "Add", exact: true }).first().click()
    const dialog = form(page)
    await dialog.getByRole("textbox", { name: "Amount" }).fill("12")
    await dialog.getByRole("combobox", { name: "Category" }).fill(name)
    await page.getByRole("option", { name: `Use “${name}”` }).click()
    await expect(
      dialog.getByRole("combobox", { name: "Category" })
    ).toHaveValue(name)
    await dialog.getByRole("textbox", { name: "Note (optional)" }).fill(note)
    await dialog.getByRole("button", { name: "Add", exact: true }).click()
    await expect(form(page)).toBeHidden()
    await expect(rowOf(page, note)).toContainText(name)

    for (const reload of [false, true]) {
      if (reload) {
        await page.reload()
        await expect(rowOf(page, note)).toBeVisible()
      }
      await page
        .getByRole("button", { name: "Add", exact: true })
        .first()
        .click()
      const again = form(page)
      await again.getByRole("combobox", { name: "Category" }).click()
      await expect(page.getByRole("option", { name })).toBeVisible()
      await page.keyboard.press("Escape")
      await again.getByRole("radio", { name: "In" }).click()
      await again.getByRole("combobox", { name: "Category" }).click()
      await expect(page.getByRole("option", { name })).toHaveCount(0)
      await page.keyboard.press("Escape")
      await page.keyboard.press("Escape")
      await expect(form(page)).toBeHidden()
    }

    await page.getByRole("button", { name: "Add", exact: true }).first().click()
    const typed = form(page).getByRole("combobox", { name: "Category" })
    await typed.fill(name.toLowerCase())
    await expect(
      page.getByRole("option", { name: `Use “${name.toLowerCase()}”` })
    ).toHaveCount(0)
    await page.getByRole("option", { name }).click()
    await expect(typed).toHaveValue(name)
  })

  test("a transaction dated in another month lands in that month", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openBudget(page)
    const note = unique("Old")
    const dialog = await fill(page, {
      amount: "9",
      category: "Bills",
      day: "2020-03-15",
      note,
    })
    await dialog.getByRole("button", { name: "Add", exact: true }).click()
    await expect(form(page)).toBeHidden()
    await expect(rowOf(page, note)).toHaveCount(0)
    await page.goto("/budget?month=2020-03")
    await expect(main(page).getByText("March 2020")).toBeVisible()
    await expect(rowOf(page, note)).toContainText("$9.00")
  })

  test("the month shows In, Out and Left over, and a category filters the list", async ({
    page,
  }) => {
    // Its own account, so a rerun or burn-in repeat starts from an empty month.
    const { repeatEachIndex, retry } = test.info()
    await signInAsDev(page, String(400 + repeatEachIndex * 2 + retry))
    await page.goto("/budget?month=2018-06")
    await expect(main(page).getByRole("term")).toHaveText([
      "In",
      "Out",
      "Left over",
    ])
    await expect(main(page).getByRole("definition")).toHaveText([
      "$0.00",
      "$0.00",
      "$0.00",
    ])
    for (const [kind, amount, category, day] of [
      ["In", "1000", "Paycheck", "2018-06-01"],
      ["Out", "300", "Groceries", "2018-06-02"],
      ["Out", "100", "Dining", "2018-06-03"],
    ] as const) {
      const dialog = await fill(page, { kind, amount, category, day })
      await dialog.getByRole("button", { name: "Add", exact: true }).click()
      await expect(form(page)).toBeHidden()
    }
    await expect(main(page).getByRole("definition")).toHaveText([
      "$1,000.00",
      "$400.00",
      "$600.00",
    ])

    const where = main(page).getByRole("region", { name: "Where it went" })
    await expect(where.getByRole("link")).toHaveText([
      /Groceries.*75%/,
      /Dining.*25%/,
    ])
    await where.getByRole("link", { name: /Dining/ }).click()
    await expect(page).toHaveURL(/category=Dining/)
    await expect(main(page).getByText("Only Dining")).toBeVisible()
    await expect(
      main(page).getByRole("region", { name: /Jun 3/ })
    ).toBeVisible()
    await expect(main(page).getByRole("region", { name: /Jun 2/ })).toHaveCount(
      0
    )
    await main(page).getByRole("link", { name: "Show all" }).click()
    await expect(page).not.toHaveURL(/category=/)
    await expect(
      main(page).getByRole("region", { name: /Jun 2/ })
    ).toBeVisible()
  })

  test("the arrows step between months", async ({ page }) => {
    await signInAsDev(page)
    await page.goto("/budget?month=2017-01")
    await main(page).getByRole("link", { name: "Previous month" }).click()
    await expect(page).toHaveURL(/month=2016-12/)
    await expect(main(page).getByText("December 2016")).toBeVisible()
    await main(page).getByRole("link", { name: "Next month" }).click()
    await expect(main(page).getByText("January 2017")).toBeVisible()
  })

  test("tapping a row edits it in the same form, and the totals follow at once", async ({
    page,
  }) => {
    const { repeatEachIndex, retry } = test.info()
    await signInAsDev(page, String(420 + repeatEachIndex * 2 + retry))
    await page.goto("/budget?month=2018-07")
    const note = unique("Fix")
    await addExpense(page, note, "10", "Dining", "2018-07-04")
    await expect(main(page).getByRole("definition")).toHaveText([
      "$0.00",
      "$10.00",
      "-$10.00",
    ])

    await rowOf(page, note).getByRole("button", { name: /^Edit/ }).click()
    const dialog = editForm(page)
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue(
      "$10.00"
    )
    await expect(
      dialog.getByRole("combobox", { name: "Category" })
    ).toHaveValue("Dining")
    await expect(
      dialog.getByRole("textbox", { name: "Note (optional)" })
    ).toHaveValue(note)
    await dialog.getByRole("textbox", { name: "Amount" }).fill("12.34")
    await dialog.getByRole("button", { name: "Save", exact: true }).click()
    await expect(dialog).toBeHidden()
    await expect(rowOf(page, note)).toContainText("$12.34")
    await expect(main(page).getByRole("definition").nth(1)).toHaveText("$12.34")

    // Saved for good, and one row, not two.
    await page.reload()
    await expect(rowOf(page, note)).toHaveCount(1)
    await expect(rowOf(page, note)).toContainText("$12.34")
  })

  test("an edit that moves the date to another month takes the row out of this one", async ({
    page,
  }) => {
    await signInAsDev(page)
    await page.goto("/budget?month=2018-08")
    const note = unique("Moves")
    await addExpense(page, note, "5", "Fun", "2018-08-10")
    await rowOf(page, note).getByRole("button", { name: /^Edit/ }).click()
    await editForm(page)
      .getByRole("textbox", { name: "Date" })
      .fill("2018-09-02")
    await editForm(page)
      .getByRole("button", { name: "Save", exact: true })
      .click()
    await expect(rowOf(page, note)).toHaveCount(0)
    await page.goto("/budget?month=2018-09")
    await expect(rowOf(page, note)).toContainText("$5.00")
  })

  test("Delete hides the row with an Undo toast, and Undo keeps it for good", async ({
    page,
  }) => {
    await signInAsDev(page)
    await page.goto("/budget?month=2018-10")
    const note = unique("Keep")
    await addExpense(page, note, "7", "Bills", "2018-10-03")
    await rowOf(page, note)
      .getByRole("button", { name: /^Actions for/ })
      .click()
    await page.getByRole("menuitem", { name: "Delete" }).click()
    await expect(rowOf(page, note)).toHaveCount(0)
    await expect(toasts(page)).toContainText("Transaction deleted")
    await expect(page.locator("#main")).toBeFocused()
    await toasts(page).getByRole("button", { name: "Undo" }).click()
    await expect(rowOf(page, note)).toBeVisible()
    await settled(page)
    await page.reload()
    await expect(rowOf(page, note)).toContainText("$7.00")
  })

  test("a delete the toast closes without Undo removes the row for good", async ({
    page,
  }) => {
    await signInAsDev(page)
    await page.goto("/budget?month=2018-11")
    const note = unique("Gone")
    await addExpense(page, note, "8", "Health", "2018-11-03")
    await rowOf(page, note)
      .getByRole("button", { name: /^Actions for/ })
      .click()
    await page.getByRole("menuitem", { name: "Delete" }).click()
    await expect(toasts(page)).toContainText("Transaction deleted")
    await page.evaluate(() => window.toast.dismiss())
    await expect(toasts(page)).toHaveCount(0)
    await settled(page)
    // A row this tab added is still in its saved list, and must not come back.
    await expect(rowOf(page, note)).toHaveCount(0)
    await page.reload()
    await expect(
      main(page).getByText("Nothing logged this month.")
    ).toBeVisible()
    await expect(rowOf(page, note)).toHaveCount(0)
  })

  test("a failed edit or delete rolls back with an error toast", async ({
    page,
    allowedProblems,
  }) => {
    allowedProblems.push(
      /Couldn't (save|delete) the transaction|Failed to load resource/
    )
    await signInAsDev(page)
    await page.goto("/budget?month=2018-12")
    const note = unique("Stays")
    await addExpense(page, note, "9", "Dining", "2018-12-03")
    await page.route("**/_serverFn/**", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue()
    )
    await rowOf(page, note).getByRole("button", { name: /^Edit/ }).click()
    await editForm(page).getByRole("textbox", { name: "Amount" }).fill("99")
    await editForm(page)
      .getByRole("button", { name: "Save", exact: true })
      .click()
    await expect(page.getByText("Couldn't save the transaction")).toBeVisible()
    await expect(rowOf(page, note)).toContainText("$9.00")

    await page.evaluate(() => window.toast.dismiss())
    await rowOf(page, note)
      .getByRole("button", { name: /^Actions for/ })
      .click()
    await page.getByRole("menuitem", { name: "Delete" }).click()
    await expect(rowOf(page, note)).toHaveCount(0)
    await page.evaluate(() => window.toast.dismiss())
    await expect(
      page.getByText("Couldn't delete the transaction")
    ).toBeVisible()
    await expect(rowOf(page, note)).toContainText("$9.00")
  })

  test("the collapsed rail keeps Budget, named by a tooltip", async ({
    page,
  }) => {
    await signInAsDev(page)
    await sidebar(page).getByRole("button", { name: "Sidebar" }).click()
    const link = sidebar(page).getByRole("link", { name: "Budget" })
    await link.hover()
    await expect(page.getByRole("tooltip", { name: "Budget" })).toBeVisible()
    await link.click()
    await expect(page).toHaveURL(/\/budget\?month=\d{4}-\d{2}$/)
  })

  test("an empty month shows one line and Add", async ({ page }) => {
    await signInAsDev(page)
    await page.goto("/budget?month=1999-01")
    await expect(
      main(page).getByText("Nothing logged this month.")
    ).toBeVisible()
    await main(page)
      .getByRole("button", { name: "Add", exact: true })
      .last()
      .click()
    await expect(form(page)).toBeVisible()
  })

  test("a failed save takes the transaction back out with an error toast", async ({
    page,
    allowedProblems,
  }) => {
    allowedProblems.push(
      /Couldn't save the transaction|Failed to load resource/
    )
    await signInAsDev(page)
    await openBudget(page)
    await page.route("**/_serverFn/**", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue()
    )
    const note = unique("Doomed")
    const dialog = await fill(page, { amount: "5", category: "Dining", note })
    await dialog.getByRole("button", { name: "Add", exact: true }).click()
    await expect(page.getByText("Couldn't save the transaction")).toBeVisible()
    await expect(rowOf(page, note)).toHaveCount(0)
  })

  test("Search's actions open the Budget, and transactions never appear in Search or the Library", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openBudget(page)
    const note = unique("Secretword")
    const dialog = await fill(page, { amount: "4", category: "Health", note })
    await dialog.getByRole("button", { name: "Add", exact: true }).click()
    await expect(rowOf(page, note)).toBeVisible()

    await page.keyboard.press("ControlOrMeta+k")
    const field = page.getByRole("combobox", { name: "Search chats" })
    await field.fill(note)
    await settled(page)
    await expect(
      page.getByRole("option", { name: new RegExp(note) })
    ).toHaveCount(0)
    await field.fill("")
    await page.getByRole("option", { name: "Budget", exact: true }).click()
    await expect(page).toHaveURL(/\/budget\?month=\d{4}-\d{2}$/)

    await sidebar(page).getByRole("link", { name: "Library" }).click()
    await expect(page).toHaveURL(/\/library$/)
    await expect(main(page).getByText(note)).toHaveCount(0)
  })
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("Budget is in the drawer, and Add opens a sheet", async ({ page }) => {
    await signInAsDev(page)
    await page.getByRole("button", { name: "Open sidebar" }).click()
    await page
      .getByRole("dialog", { name: "Chats" })
      .getByRole("link", { name: "Budget" })
      .click()
    await expect(page).toHaveURL(/\/budget\?month=\d{4}-\d{2}$/)
    await main(page)
      .getByRole("button", { name: "Add", exact: true })
      .first()
      .click()
    const sheet = form(page)
    await expect(sheet).toBeVisible()
    await expect(sheet).toHaveAttribute("data-presentation", "sheet")
    await expect(
      sheet.getByRole("textbox", { name: "Amount" })
    ).toHaveAttribute("inputmode", "decimal")
  })

  test("a very long category name stays readable in the picker, the breakdown and the list", async ({
    page,
  }) => {
    await signInAsDev(page)
    await page.getByRole("button", { name: "Open sidebar" }).click()
    await page
      .getByRole("dialog", { name: "Chats" })
      .getByRole("link", { name: "Budget" })
      .click()
    const name = `${unique("Long").replaceAll("-", "")}${"x".repeat(40)}`.slice(
      0,
      40
    )
    const note = unique("Wide")
    const overflows = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      )
    await main(page)
      .getByRole("button", { name: "Add", exact: true })
      .first()
      .click()
    const sheet = form(page)
    await sheet.getByRole("textbox", { name: "Amount" }).fill("9")
    await sheet.getByRole("combobox", { name: "Category" }).fill(name)
    await page.getByRole("option", { name: `Use “${name}”` }).click()
    await expect(sheet.getByRole("combobox", { name: "Category" })).toHaveValue(
      name
    )
    await sheet.getByRole("textbox", { name: "Note (optional)" }).fill(note)
    await sheet.getByRole("button", { name: "Add", exact: true }).click()
    await expect(form(page)).toBeHidden()
    await expect(rowOf(page, note)).toContainText(name)
    expect(await overflows()).toBe(false)

    await main(page)
      .getByRole("button", { name: "Add", exact: true })
      .first()
      .click()
    await form(page).getByRole("combobox", { name: "Category" }).click()
    await expect(page.getByRole("option", { name })).toBeVisible()
    expect(await overflows()).toBe(false)
  })
})
