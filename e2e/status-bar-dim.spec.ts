// On iOS the status bar is painted from the page's top edge, not from our scrims, so it stayed light while a sheet or the drawer dimmed everything below it.
// watchScrim (src/lib/scrim-status-bar.ts) colors it with the scrim once the sheet or drawer has settled, and back when it's gone. e2e/status-bar.ts models how iOS reads the bar.
import { expect, openDrawer, send, signInAsDev, test } from "./session"
import { statusBar, watchStatusBar } from "./status-bar"

const LIGHT = "rgb(249, 248, 247)"
const red = (color: string) => Number(/rgb\((\d+)/.exec(color)?.[1])

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

test("the drawer pushes the page aside with no dim, so the status bar takes the drawer's fill, and the page color under Search over it", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true })
  })
  await watchStatusBar(page)
  await signInAsDev(page)
  await expect.poll(() => statusBar(page)).toBe(LIGHT)

  const drawer = await openDrawer(page)
  // The bar is one color across the width, so it takes the drawer's real fill, whatever that token is.
  const fill = await drawer.evaluate(
    (el) => getComputedStyle(el).backgroundColor
  )
  await expect.poll(() => statusBar(page)).toBe(fill)

  await page.getByRole("button", { name: "Search" }).last().tap()
  await expect(page.locator('[data-slot="dialog-content"]')).toBeVisible()
  await expect.poll(() => statusBar(page)).toBe(LIGHT)

  // Escape closes Search and the drawer under it together.
  await page.keyboard.press("Escape")
  await expect(drawer).toBeHidden()
  await expect.poll(() => statusBar(page)).toBe(LIGHT)
})

test.describe("in dark", () => {
  test.use({ colorScheme: "dark" })

  test("the status bar takes the drawer's real fill in dark too", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { value: true })
    })
    await watchStatusBar(page)
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    const fill = await drawer.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    )
    await expect.poll(() => statusBar(page)).toBe(fill)
  })
})

test("a computer's browser is left alone", async ({ page }) => {
  await watchStatusBar(page)
  await signInAsDev(page)
  await openDrawer(page)
  await expect(page.locator('[data-slot="status-bar-nudge"]')).toHaveCount(0)
  expect(await statusBar(page)).toBe(LIGHT)
})

test("a sheet alone dims it too: the header's Chat actions", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true })
  })
  await watchStatusBar(page)
  await signInAsDev(page)
  await send(page, "Dim the bar")
  await expect.poll(() => statusBar(page)).toBe(LIGHT)
  await page.getByRole("button", { name: "Chat actions" }).tap()
  await expect(page.getByRole("menu")).toBeVisible()
  await expect.poll(async () => red(await statusBar(page))).toBeLessThan(250)
  await page.keyboard.press("Escape")
  await expect(page.getByRole("menu")).toBeHidden()
  await expect.poll(() => statusBar(page)).toBe(LIGHT)
})
