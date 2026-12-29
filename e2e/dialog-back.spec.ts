// Back (an iPhone's edge swipe) closes an open dialog (Search, Settings, a viewer) instead of leaving the page behind it, and leaves no extra history entry (#578).
import type { Page } from "@playwright/test"

import {
  expect,
  findWords,
  hydrated,
  openDrawer,
  openFiles,
  madeUpWord,
  overlaysGone,
  pick,
  replies,
  send,
  settled,
  sidebar,
  signInAsDev,
  test,
} from "./session"

const PHOTO = "e2e/fixtures/small.jpg"
const dialog = (page: Page) => page.getByRole("dialog", { name: "Search" })
const field = (page: Page) =>
  page.getByRole("combobox", { name: "Search chats" })

/** Sends `text` in a new chat and waits for the reply; the chat's path. */
async function chatSaying(page: Page, text: string) {
  await send(page, text)
  await expect(replies(page)).toHaveText([/Done\.$/])
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  return new URL(page.url()).pathname
}

// Back (an iPhone's edge swipe) closes an open dialog instead of leaving the page behind it (#578).
test.describe("Back with a dialog open", () => {
  test("closes Search and stays in the chat; Escape leaves history as it was", async ({
    page,
  }) => {
    await signInAsDev(page)
    const path = await chatSaying(page, "Back closes search")
    await hydrated(page)
    await page.keyboard.press("ControlOrMeta+k")
    await expect(dialog(page)).toBeVisible()
    await page.goBack()
    await expect(dialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`${path}$`))

    // Closed with Escape, the entry it added goes again: one Back leaves the chat.
    await page.keyboard.press("ControlOrMeta+k")
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(dialog(page)).toHaveCount(0)
    await overlaysGone(page)
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await page.goBack()
    await expect(page).not.toHaveURL(new RegExp(`${path}$`))
  })

  test("a pick replaces the entry, so one Back returns", async ({ page }) => {
    await signInAsDev(page)
    const word = madeUpWord()
    const path = await chatSaying(page, `Pick ${word}`)
    await page.goto("/")
    await hydrated(page)
    await findWords(page, word)
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
  })

  test("Search reopened the moment it closes stays open", async ({ page }) => {
    await signInAsDev(page)
    await chatSaying(page, "Reopen fast")
    await hydrated(page)
    await page.keyboard.press("ControlOrMeta+k")
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press("Escape")
    await page.keyboard.press("ControlOrMeta+k")
    await expect
      .poll(() => page.evaluate(() => history.state?.overlays ?? 0))
      .toBeGreaterThan(0)
    await settled(page)
    await expect(dialog(page)).toBeVisible()
  })

  test("Settings opened from Search leaves no Search entry: one Back closes it", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await signInAsDev(page)
    const path = await chatSaying(page, "Settings from search")
    await hydrated(page)
    await page.keyboard.press("ControlOrMeta+k")
    await field(page).fill("settings")
    await page.keyboard.press("Enter")
    const settings = page.getByRole("dialog", { name: "Settings" })
    await expect(settings).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
    await page.goBack()
    await expect(settings).toHaveCount(0)
    await expect(dialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    expect(await page.evaluate(() => history.state?.overlays ?? 0)).toBe(0)
  })

  test("Files opened from its row closes on one Back, and from the phone drawer too", async ({
    page,
  }) => {
    await signInAsDev(page)
    const path = await chatSaying(page, "Files then back")
    await hydrated(page)
    const files = await openFiles(page)
    await page.goBack()
    await expect(files).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    expect(await page.evaluate(() => history.state?.overlays ?? 0)).toBe(0)

    await page.setViewportSize({ width: 390, height: 844 })
    await openFiles(page)
    await page.goBack()
    await expect(files).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    expect(await page.evaluate(() => history.state?.overlays ?? 0)).toBe(0)
  })

  test("closes Settings", async ({ page }) => {
    await signInAsDev(page)
    await hydrated(page)
    await sidebar(page)
      .getByRole("button", { name: "Dev", exact: true })
      .click()
    const settings = page.getByRole("dialog", { name: "Settings" })
    await expect(settings).toBeVisible()
    await page.goBack()
    await expect(settings).toHaveCount(0)
    await expect(page).toHaveURL(/\/$/)
  })
})

// The router set back any element it had seen scroll, by its place in the page: a reopened phone sheet's scroller went
// back to 0 as the sheet slid up, so Settings ended below the screen with the page behind still dimmed.
test.describe("a phone sheet closed and opened again", () => {
  test.use({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,
  })

  test("slides all the way up", async ({ page }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    const settings = page.getByRole("dialog", { name: "Settings" })
    for (let open = 1; open <= 2; open++) {
      await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
      await expect
        .poll(() => settings.evaluate((el) => el.getBoundingClientRect().top))
        .toBeLessThan(200)
      await settings.getByRole("button", { name: "Close" }).tap()
      await expect(settings).toHaveCount(0)
      await overlaysGone(page)
    }
  })
})

test("Open chat from a file's viewer leaves one entry, not two (#578)", async ({
  page,
}) => {
  await signInAsDev(page)
  await pick(page, [PHOTO])
  await send(page, "Photo for the viewer")
  await expect(replies(page)).toHaveText([/Done\.$/])
  const photoChat = new URL(page.url()).pathname
  await page
    .getByRole("link", { name: "New Chat", exact: true })
    .first()
    .click()
  await expect(page).not.toHaveURL(new RegExp(`${photoChat}$`))
  const here = page.url()
  const files = await openFiles(page)
  await files
    .getByRole("button", { name: /small\.jpg/ })
    .first()
    .click()
  await page
    .getByRole("dialog")
    .and(page.locator("[data-nested]"))
    .getByRole("link", { name: "Open chat" })
    .click()
  await expect(page).toHaveURL(new RegExp(`${photoChat}\\?m=`))
  await expect(files).toHaveCount(0)
  // One Back returns to the chat Files was opened from, with no dialog's entry left over.
  await page.goBack()
  await expect(page).toHaveURL(here)
  expect(await page.evaluate(() => history.state?.overlays ?? 0)).toBe(0)
})
