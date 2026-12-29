import AxeBuilder from "@axe-core/playwright"

import { expect, openDrawer, send, signInAsDev, test } from "./session"

// The grab bar on phone sheets (`sheet-handle`, src/styles/app.css): a
// ::before on a Menu sheet (the model picker is a popover on every screen), so it is in no accessibility tree. A
// computer's popover has none. Swipe-to-close is ui-sdk's own.

const bar = (selector: string) => (page: import("@playwright/test").Page) =>
  page
    .locator(selector)
    .evaluate((el) => getComputedStyle(el, "::before").content)

const modelPicker = (page: import("@playwright/test").Page) =>
  page.getByRole("combobox", { name: "Model" })

/** Opens the saved chat's actions menu, a sheet on a phone. */
async function openChatActions(page: import("@playwright/test").Page) {
  await signInAsDev(page)
  await send(page, "Hello")
  await page.getByRole("button", { name: "Chat actions" }).tap()
}

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,
  })

  test("the chat actions sheet shows the bar, and axe stays clean", async ({
    page,
  }) => {
    await openChatActions(page)
    const sheet = page.locator('[data-slot="menu-content"]')
    await expect(sheet).toHaveAttribute("data-presentation", "sheet")
    expect(await bar('[data-slot="menu-content"]')(page)).toBe('""')
    // Chromium has no -webkit-touch-callout, so only user-select is checked.
    await expect(sheet).toHaveCSS("user-select", "none")
    const { violations } = await new AxeBuilder({ page })
      .include('[data-slot="menu-content"]')
      .analyze()
    expect(violations.filter((v) => v.impact === "serious")).toEqual([])
  })

  // Phone sheets float 8px inside the screen's edges with all corners round (`sheet-float`); the page shows in the gap. No safe area in Chromium, so the bottom gap is the 8px.
  test("a Menu sheet floats 8px inside the edges, and a downward swipe still closes it", async ({
    page,
  }) => {
    await openChatActions(page)
    const sheet = page.locator('[data-slot="menu-content"]')
    await expect(sheet).toHaveAttribute("data-presentation", "sheet")
    await expect
      .poll(async () => {
        const box = await sheet.boundingBox()
        return box && [box.x, box.x + box.width, box.y + box.height]
      })
      .toEqual([8, 382, 772])
    await expect(sheet).toHaveCSS("border-bottom-left-radius", "20px")
    await expect(sheet).toHaveCSS("box-shadow", "none")

    const client = await page.context().newCDPSession(page)
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: y === undefined ? [] : [{ x: 195, y }],
      })
    await touch("touchStart", 560)
    for (let y = 560; y <= 760; y += 20) await touch("touchMove", y)
    await touch("touchEnd")
    await client.detach()
    await expect(sheet).toHaveCount(0)
  })

  test("a Dialog sheet floats too", async ({ page }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
    const dialog = page.getByRole("dialog", { name: "Settings" })
    await expect(dialog).toHaveAttribute("data-presentation", "sheet")
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox()
        return box && [box.x, box.x + box.width, box.y + box.height]
      })
      .toEqual([8, 382, 772])
    await expect(dialog).toHaveCSS("border-top-left-radius", "20px")
    await expect(dialog).toHaveCSS("border-bottom-right-radius", "20px")
  })

  test("the Menu sheet can't be text-selected either", async ({ page }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Chats options" }).tap()
    const sheet = page.locator('[data-slot="menu-content"]')
    await expect(sheet).toHaveAttribute("data-presentation", "sheet")
    await expect(sheet).toHaveCSS("user-select", "none")
  })
})

test("a computer's popover has no bar", async ({ page }) => {
  await signInAsDev(page)
  await modelPicker(page).click()
  const popover = page.locator('[data-slot="select-content"]')
  await expect(popover).toHaveAttribute("data-presentation", "popover")
  expect(await bar('[data-slot="select-content"]')(page)).toBe("none")
  expect(
    await popover.evaluate((el) => getComputedStyle(el).userSelect)
  ).not.toBe("none")
})

test.describe("a tap right after a sheet closes", () => {
  test.use({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,
  })

  // Native sheets hand the next tap to the page at once; ui-sdk's backdrop
  // would eat it through the close animation (src/styles/app.css).
  test("reaches the page, not the closing sheet's backdrop", async ({
    page,
  }) => {
    await openChatActions(page)
    await expect(page.locator('[data-slot="menu-content"]')).toHaveAttribute(
      "data-presentation",
      "sheet"
    )
    const sidebar = await page
      .getByRole("button", { name: "Open sidebar" })
      .boundingBox()
    if (sidebar === null) throw new Error("no sidebar button")
    // Tap outside the sheet, on the dimmed page, then the sidebar button
    // before the sheet has finished leaving. No actionability wait: a
    // plain tap() would wait out the backdrop and hide the bug.
    await page.touchscreen.tap(195, 60)
    await page.touchscreen.tap(
      sidebar.x + sidebar.width / 2,
      sidebar.y + sidebar.height / 2
    )
    await expect(page.getByRole("dialog", { name: "Chats" })).toBeVisible({
      timeout: 600,
    })
  })
})
