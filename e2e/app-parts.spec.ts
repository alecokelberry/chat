import type { Locator, Page } from "@playwright/test"

import { expect, greeting, openDrawer, signInAsDev, test } from "./session"

// The app-wide parts every page gets: the toast area
// (src/components/ui/toast.tsx), always dark, bottom right on a computer and
// at the bottom on a phone, clear of the top edge where Safari takes the status bar's color from it.
// Press feedback and Skip to content are tested as components (*.browser.test.tsx).

const region = (page: Page) =>
  page.getByRole("region", { name: "Notifications" })

/** Shows a toast through the test build's window.toast, as a feature will
 *  through toast(). */
async function showToast(page: Page, title: string, duration: number) {
  await page.evaluate(
    ([title, duration]) => window.toast(title, { duration }),
    [title, duration] as const
  )
}

/** Where a toast sits on the screen, in whole pixels. */
async function edges(toast: Locator) {
  const box = await toast.boundingBox()
  if (box === null) return null
  return {
    left: Math.round(box.x),
    top: Math.round(box.y),
    right: Math.round(box.x + box.width),
    bottom: Math.round(box.y + box.height),
    width: Math.round(box.width),
  }
}

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  for (const colorScheme of ["light", "dark"] as const) {
    test(`a toast shows dark at the bottom right and times out (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme })
      await signInAsDev(page)
      await showToast(page, "Chat deleted", 3000)

      const toast = region(page).getByRole("listitem")
      await expect(toast).toContainText("Chat deleted")
      // Dark in both themes: --toast, #363636.
      await expect(toast).toHaveCSS("background-color", "rgb(54, 54, 54)")
      // 356px wide, 24px in from the right, once it has slid in; its height is above the composer (below).
      await expect
        .poll(() => edges(toast))
        .toMatchObject({ width: 356, right: 1440 - 24 })

      await expect(toast).toHaveCount(0)
    })
  }

  test("an agent sees no toast area while empty, and a toast's Undo while one shows", async ({
    page,
  }) => {
    await signInAsDev(page)
    const entries = () =>
      page.evaluate(() =>
        window.agent
          .snapshot()
          .filter((entry) => entry.offPage !== true)
          .map((entry) => ({ label: entry.label, buttons: entry.buttons }))
      )
    const before = await entries()
    expect(before.map((entry) => entry.label)).toContain("Skip to content")
    // Nothing unnamed: an empty region is left out, not listed bare.
    expect(before.filter((entry) => (entry.label ?? "") === "")).toEqual([])

    await page.evaluate(() =>
      window.toast("Chat deleted", {
        duration: 5000,
        action: { label: "Undo", onAction: () => undefined },
      })
    )
    await expect(region(page)).toBeVisible()
    const during = await entries()
    expect(during.filter((entry) => (entry.label ?? "") === "")).toEqual([])
    expect(during).toContainEqual({
      label: "Chat deleted",
      buttons: ["Undo"],
    })
  })
})

for (const width of [768, 1024, 1440]) {
  test(`a toast clears the composer's Send button at ${width} wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await signInAsDev(page)
    await expect(greeting(page)).toBeVisible()
    await page.evaluate(() => window.toast("Chat deleted", { duration: 30000 }))
    const toast = region(page).getByRole("listitem").last()
    await expect(toast).toContainText("Chat deleted")
    const send = page.getByRole("button", { name: "Send" })
    await expect
      .poll(async () => {
        const [a, b] = [await edges(toast), await send.boundingBox()]
        return a !== null && b !== null && a.bottom <= b.y
      })
      .toBe(true)
  })
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  for (const colorScheme of ["light", "dark"] as const) {
    test(`a toast shows at the bottom and times out (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme })
      await signInAsDev(page)
      await showToast(page, "Chat deleted", 3000)

      const toast = region(page).getByRole("listitem")
      await expect(toast).toContainText("Chat deleted")
      await expect(toast).toHaveCSS("background-color", "rgb(54, 54, 54)")
      // Between the page's 16px gutters once it has slid in, above the composer.
      await expect
        .poll(() => edges(toast))
        .toMatchObject({ left: 16, right: 390 - 16 })

      await expect(toast).toHaveCount(0)
    })
  }

  test("Undo tapped over the open drawer runs, and the drawer stays open", async ({
    page,
  }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await page.evaluate(() =>
      window.toast("Chat deleted", {
        duration: 30000,
        action: {
          label: "Undo",
          onAction: () => Object.assign(window, { undone: true }),
        },
      })
    )
    await region(page).getByRole("button", { name: "Undo" }).tap()
    await expect.poll(() => page.evaluate(() => "undone" in window)).toBe(true)
    await expect(drawer).toBeVisible()

    // Clear of the drawer's New Chat button and of the page's composer.
    await page.evaluate(() =>
      window.toast("Chat deleted", {
        duration: 30000,
        action: { label: "Undo", onAction: () => undefined },
      })
    )
    const last = region(page).getByRole("listitem").last()
    const newChat = await drawer
      .getByRole("button", { name: "New Chat" })
      .boundingBox()
    expect(newChat).not.toBeNull()
    // The toast lifts clear of the bar as it settles, so poll rather than measure its first frame.
    await expect
      .poll(async () => {
        const toast = await edges(last)
        if (toast === null || newChat === null) return false
        return (
          toast.top >= newChat.y + newChat.height || toast.bottom <= newChat.y
        )
      })
      .toBe(true)
  })
})

declare global {
  interface Window {
    toast: typeof import("@ui-sdk/react/toast").toast
  }
}
