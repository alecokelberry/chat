// ui-sdk copies a sheet's --sheet-backdrop onto its host when it opens, so a theme switched while a sheet is open must refresh that copy (src/components/ui/preferences.tsx).
import { expect, openDrawer, signInAsDev, test } from "./session"

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  colorScheme: "light",
})

test("the scrim behind an open sheet takes the new theme's strength", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  await drawer.getByRole("button", { name: "Chats options" }).tap()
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
  // The app follows the device's scheme until one is picked, so the device going dark switches the theme with the menu open.
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(page.locator("html")).toHaveAttribute(
    "data-color-scheme",
    "system"
  )
  await expect
    .poll(async () => {
      const now = await scrim()
      return now.live !== light.live && now.shown === now.live
    })
    .toBe(true)
})
