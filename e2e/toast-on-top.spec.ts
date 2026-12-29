import {
  closeDeleteToast,
  expect,
  longPress,
  openDrawer,
  send,
  signInAsDev,
  test,
} from "./session"

const TITLE = "Talking to the mock model"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

// Undo on a chat deleted from the drawer takes its own tap, even when a
// backdrop was shown after the toast (src/lib/toast-on-top.ts): ui-sdk
// left the drawer's clear backdrop above the toast, so on an iPhone the
// tap closed the drawer and the chat stayed deleted.
test("Undo stays above the drawer's backdrop", async ({ page }) => {
  await signInAsDev(page)
  await send(page, "Undo from my phone")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITLE)
  const path = new URL(page.url()).pathname
  await page.goto("/")
  const drawer = await openDrawer(page)
  await longPress(page, drawer.locator(`a[href="${path}"]`))
  await page.getByRole("menuitem", { name: "Delete" }).tap()
  const undo = page
    .getByRole("region", { name: "Notifications" })
    .locator("[data-slot=toast]:not([data-ending-style])")
    .getByRole("button", { name: "Undo" })
  await expect(undo).toBeVisible()
  // Something shown after the toast: ui-sdk raises the toast over a layer's
  // own popup, but not over a backdrop.
  await page
    .locator("[data-slot=drawer-backdrop]")
    .evaluate((el: HTMLElement) => {
      el.hidePopover()
      el.showPopover()
    })
  // Where the finger lands, not Playwright's tap, which waits out a cover.
  await expect
    .poll(() =>
      undo.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const x = box.x + box.width / 2
        const y = box.y + box.height / 2
        return el.contains(document.elementFromPoint(x, y))
      })
    )
    .toBe(true)
  const box = await undo.boundingBox()
  if (box === null) throw new Error("Undo has no box")
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await expect(drawer.locator(`a[href="${path}"]`)).toHaveText(TITLE)
  await expect(drawer).toBeVisible()
  // Gone for good, so the chat doesn't crowd the agent test's first 100
  // controls. After a reload: the backdrop shown out of turn covers the drawer.
  await page.reload()
  await openDrawer(page)
  await longPress(page, drawer.locator(`a[href="${path}"]`))
  await page.getByRole("menuitem", { name: "Delete" }).tap()
  await expect(undo).toBeVisible()
  await closeDeleteToast(page)
})
