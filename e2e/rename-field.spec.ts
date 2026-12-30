import {
  expect,
  fakeKeyboard,
  longPress,
  openDrawer,
  send,
  signInAsDev,
  test,
} from "./session"

// The Rename field on a phone (RenameField in src/components/chat/chat-actions.tsx).
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

test("a long title opens with the end of it showing", async ({ page }) => {
  await signInAsDev(page)
  await send(page, "Name me")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Talking to the mock model"
  )
  const drawer = await openDrawer(page)
  const field = page.getByRole("textbox", { name: "Chat title" })
  const rename = async (name: string | RegExp) => {
    await longPress(page, drawer.getByRole("link", { name }).first())
    await page.getByRole("menuitem", { name: "Rename" }).tap()
    await field.waitFor()
  }
  await rename("Talking to the mock model")
  await field.fill("A title far too long to fit in the field ".repeat(3))
  await field.press("Enter")
  await expect(field).toBeHidden()
  await rename(/^A title far/)
  const atEnd = await field.evaluate(
    (el: HTMLInputElement) =>
      el.scrollWidth > el.clientWidth &&
      el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
  )
  expect(atEnd).toBe(true)
})

// #700: with the keyboard up the drawer is as short as the visual viewport; the row being renamed must stay on screen above the bottom bar, with ✕ and ✓ under a finger's reach (not under the bar, which would take the tap and blur-save the name).
test("renaming a low row with the keyboard up keeps it and its ✕ ✓ reachable", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  const last = drawer.getByRole("link", { name: "Seeded a month ago" })
  // Dev's list grows across tests: scrolled to its end this row sits at the bottom (clear of the bar), the worst place for the keyboard.
  await last.evaluate((el) => {
    let parent = el.parentElement
    while (parent !== null && parent.scrollHeight <= parent.clientHeight)
      parent = parent.parentElement
    parent?.scrollTo(0, parent.scrollHeight)
  })
  let top = -1
  await expect
    .poll(async () => {
      const before = top
      top = (await last.boundingBox())?.y ?? -2
      return top === before
    })
    .toBe(true)
  await longPress(page, last)
  await page.getByRole("menuitem", { name: "Rename" }).tap()
  const field = page.getByRole("textbox", { name: "Chat title" })
  await field.waitFor()
  const keyboard = 420
  await fakeKeyboard(page, keyboard)
  const buttons = [
    drawer.getByRole("button", { name: "Cancel" }),
    drawer.getByRole("button", { name: "Save" }),
  ]
  for (const button of [field, ...buttons]) {
    await expect(button).toBeVisible()
    await expect
      .poll(async () => {
        const box = await button.boundingBox()
        if (box === null) return false
        const x = box.x + box.width / 2
        const y = box.y + box.height / 2
        // On screen above the keyboard, and what a tap there lands on is the control itself.
        if (y > keyboard) return false
        return button.evaluate(
          (el, { px, py }) => {
            const hit = document.elementFromPoint(px, py)
            return hit !== null && (el === hit || el.contains(hit))
          },
          { px: x, py: y }
        )
      })
      .toBe(true)
  }
  // Clear of the list's bottom fade (3.5rem), so the text isn't faded, and ✕ and ✓ have room for a 40px touch area each.
  await expect
    .poll(
      async () =>
        ((await field.boundingBox())?.y ?? 0) +
        (await field.evaluate((el) => el.getBoundingClientRect().height))
    )
    .toBeLessThanOrEqual(keyboard - 56)
  const [cancel, save] = await Promise.all(
    buttons.map((button) => button.boundingBox())
  )
  expect((save?.x ?? 0) - (cancel?.x ?? 0)).toBeGreaterThanOrEqual(40)
})
