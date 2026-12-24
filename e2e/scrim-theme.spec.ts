// ui-sdk copies a sheet's --sheet-backdrop onto its host when it opens, so a theme switched while a sheet is open must refresh that copy (src/components/ui/preferences.tsx).
import { expect, openDrawer, signInAsDev, test } from "./session"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

test("the scrim behind an open sheet takes the new theme's strength", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  const scrim = () =>
    menu.evaluate((el) => {
      const probe = document.createElement("span")
      probe.style.color = "var(--overlay)"
      document.body.appendChild(probe)
      const live = getComputedStyle(probe).color
      const host = el.closest<HTMLElement>('[data-slot="menu-viewport"]')
      probe.style.color = host?.style.getPropertyValue("--sheet-backdrop") ?? ""
      const shown = getComputedStyle(probe).color
      probe.remove()
      return { live, shown }
    })
  const light = await scrim()
  expect(light.shown).toBe(light.live)
  await menu.getByRole("menuitem", { name: "Theme" }).tap()
  await expect(page.locator("html")).toHaveAttribute(
    "data-color-scheme",
    "dark"
  )
  await expect
    .poll(async () => {
      const now = await scrim()
      return now.shown === now.live
    })
    .toBe(true)
  expect((await scrim()).live).not.toBe(light.live)
})

test("the drawer's own scrim follows the theme with no help", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  const backdrop = page.locator('[data-slot="drawer-backdrop"]')
  const fill = () =>
    backdrop.evaluate((el) => getComputedStyle(el).backgroundColor)
  const light = await fill()
  await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
  await page.getByRole("menuitem", { name: "Theme" }).tap()
  await expect(page.locator("html")).toHaveAttribute(
    "data-color-scheme",
    "dark"
  )
  await expect.poll(fill).not.toBe(light)
  const dark = await fill()
  const live = await page.evaluate(() => {
    const probe = document.createElement("span")
    probe.style.color = "var(--overlay)"
    document.body.appendChild(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  })
  expect(dark).toBe(live)
})
