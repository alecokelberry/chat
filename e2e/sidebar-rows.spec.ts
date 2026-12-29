import { expect, signInAsOwner, test } from "./session"

// How the phone drawer lays out its top and its rows (src/components/chat/chat-sidebar.tsx),
// checked at 390 wide with touch.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

// Touch has no ⋯, so a row's title runs to the row's padding, not to the space the ⋯ takes on a
// computer.
test("a title uses the whole row on touch", async ({ page }) => {
  await signInAsOwner(page)
  await page.getByRole("button", { name: "Open sidebar" }).tap()
  const drawer = page.getByRole("dialog", { name: "Chats" })
  const long = drawer.getByRole("link", { name: /^An unreasonably long/ })
  await expect(long).toBeVisible()
  // Measured in one step, since the drawer may still be sliding in.
  const gap = await long.evaluate((row) => {
    const title = row.firstElementChild
    if (title === null) throw new Error("The row has no title")
    return (
      row.getBoundingClientRect().right - title.getBoundingClientRect().right
    )
  })
  // 8px of end padding: nothing is kept for a ⋯.
  expect(gap).toBeCloseTo(8, 0)
})

// Rows scroll up under the Files row, so it must not be see-through.
test("the Files row has the drawer's own background", async ({ page }) => {
  await signInAsOwner(page)
  await page.getByRole("button", { name: "Open sidebar" }).tap()
  const drawer = page.getByRole("dialog", { name: "Chats" })
  // The row's wrapper and the column holding it, which paints the drawer.
  const fills = await drawer
    .getByRole("button", { name: "Files" })
    .evaluate((files) => {
      const wrap = files.parentElement
      const column = wrap?.parentElement
      if (!wrap || !column) throw new Error("The Files row has no wrapper")
      return [wrap, column].map((el) => getComputedStyle(el).backgroundColor)
    })
  expect(fills[0]).not.toBe("rgba(0, 0, 0, 0)")
  expect(fills[0]).toBe(fills[1])
})

// DESIGN.md: rows in the phone drawer are 17px type on 44px rows (a title, the Files row, Show more).
test("the drawer's rows are 17px on 44px", async ({ page }) => {
  await signInAsOwner(page)
  await page.getByRole("button", { name: "Open sidebar" }).tap()
  const drawer = page.getByRole("dialog", { name: "Chats" })
  const rows = [
    drawer.getByRole("link").first(),
    drawer.getByRole("button", { name: "Files" }),
    drawer.getByRole("button", { name: "Show more" }),
  ]
  for (const row of rows) {
    await expect(row).toBeVisible()
    const size = await row.evaluate((el) => [
      getComputedStyle(el).fontSize,
      el.getBoundingClientRect().height,
    ])
    expect(size).toEqual(["17px", 44])
  }
})
