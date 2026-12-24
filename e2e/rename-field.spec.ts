import {
  expect,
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
