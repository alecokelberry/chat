// The phone's tab bar: Chat and Files under the composer. One bar serves the whole shell: Files is a screen above the page with a large title and round Search and Filter buttons, the bar never moves; Chat or Back returns.
import { readFileSync } from "node:fs"

import type { Locator, Page } from "@playwright/test"

import {
  expect,
  filesDialog,
  hydrated,
  openDrawer,
  overlaysGone,
  pick,
  replies,
  send,
  signInAsDev,
  test,
  unique,
} from "./session"

/** A Dev account of this test's own (3 digits, apart from the workers' 0 to 15 and the screenshots' 100s): these tests send chats and files, which would otherwise pile onto the shared list that other specs' seeded rows sit in, in every run and burn-in repeat. */
function ownAccount() {
  const { title, repeatEachIndex, retry } = test.info()
  let hash = 0
  for (const char of title) hash = (hash * 31 + char.charCodeAt(0)) % 50
  return String(400 + hash * 10 + ((repeatEachIndex * 2 + retry) % 10))
}

/** Sending leaves the composer focused, which hides the bar (a keyboard is up): let go of it. */
async function letGo(page: Page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
  })
}

/** Files' Search and Filter show once the account holds a file. */
async function sendAFile(page: Page) {
  await pick(page, [
    {
      name: `Canyon-${unique("f").slice(2)}.jpg`,
      mimeType: "image/jpeg",
      buffer: readFileSync("e2e/fixtures/small.jpg"),
    },
  ])
  await send(page, unique("Photo"))
  await expect(replies(page)).toHaveText([/Done\./])
  await letGo(page)
}

async function boxOf(target: Locator) {
  const box = await target.boundingBox()
  if (box === null) throw new Error("no box")
  return box
}

async function expectBarUnder(page: Page) {
  const tabs = page.getByRole("tablist", { name: "Chat or Files" })
  await expect(tabs).toBeVisible()
  await expect(page.getByRole("tab", { name: "Chat" })).toHaveAttribute(
    "aria-selected",
    "true"
  )
  await expect(page.getByRole("tab", { name: "Files" })).toHaveAttribute(
    "aria-selected",
    "false"
  )
  const composer = await boxOf(page.getByRole("group", { name: "Attachments" }))
  const box = await boxOf(tabs)
  expect(box.y).toBeGreaterThan(composer.y + composer.height - 1)
  expect(box.y + box.height).toBeLessThanOrEqual(844)
}

test.describe("at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("sits under the composer on a new chat and a saved one, and the drawer has no Files row", async ({
    page,
  }) => {
    await signInAsDev(page, ownAccount())
    await hydrated(page)
    await expectBarUnder(page)
    await send(page, unique("Tab bar"))
    await letGo(page)
    await expectBarUnder(page)
    const drawer = await openDrawer(page)
    await expect(drawer.getByRole("button", { name: "Files" })).toHaveCount(0)
  })

  test("Files is a screen above the one bar, which never moves, and Chat closes it", async ({
    page,
  }) => {
    await signInAsDev(page, ownAccount())
    await sendAFile(page)
    const bars = page.getByRole("tablist", { name: "Chat or Files" })
    const rest = await boxOf(bars)
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    const files = filesDialog(page)
    await expect(files).toBeVisible()
    await expect(files.locator("[data-slot=files-title]")).toBeVisible()
    await expect(files.getByRole("button", { name: "Search" })).toBeVisible()
    await expect(files.getByRole("button", { name: "Filter" })).toBeVisible()
    // Whole width, down to the bar; the page behind is out of reach.
    const screen = await boxOf(files)
    expect(screen.width).toBe(390)
    expect(screen.y + screen.height).toBeLessThanOrEqual(rest.y + 1)
    await expect(bars).toHaveCount(1)
    expect(await boxOf(bars)).toEqual(rest)
    await expect(page.getByRole("tab", { name: "Files" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    // The page behind is inert: no focus, no taps, out of a screen reader's reach.
    await expect(
      page.locator("[inert]").getByRole("button", { name: "Open sidebar" })
    ).toHaveCount(1)
    await page.getByRole("tab", { name: "Chat" }).tap()
    await expect(files).toHaveCount(0)
    await overlaysGone(page)
    expect(await boxOf(bars)).toEqual(rest)
    await expect(page.getByRole("tab", { name: "Chat" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
  })

  test("tabs tapped in quick turns all count", async ({ page }) => {
    await signInAsDev(page)
    await hydrated(page)
    const files = page.getByRole("tab", { name: "Files", exact: true })
    const chat = page.getByRole("tab", { name: "Chat", exact: true })
    for (let turn = 0; turn < 3; turn++) {
      await files.tap()
      await chat.tap()
    }
    await files.tap()
    await expect(filesDialog(page)).toBeVisible()
    await chat.tap()
    await expect(filesDialog(page)).toHaveCount(0)
    await overlaysGone(page)
  })

  test("a private chat and its draft survive a trip to Files", async ({
    page,
  }) => {
    await signInAsDev(page)
    await page.goto("/private")
    await hydrated(page)
    const box = page.getByRole("textbox", { name: "Message" })
    await box.fill("a draft to keep")
    await letGo(page)
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    await expect(filesDialog(page)).toBeVisible()
    await page.getByRole("tab", { name: "Chat" }).tap()
    await expect(filesDialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(/\/private/)
    await expect(box).toHaveValue("a draft to keep")
  })

  test("Back closes Files and leaves no history entry", async ({ page }) => {
    await signInAsDev(page)
    await hydrated(page)
    const before = page.url()
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    await expect(filesDialog(page)).toBeVisible()
    await page.goBack()
    await expect(filesDialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(before)
    await overlaysGone(page)
  })

  test("the filter picks what Files shows", async ({ page }) => {
    await signInAsDev(page, ownAccount())
    await sendAFile(page)
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    const files = filesDialog(page)
    await files.getByRole("button", { name: "Filter" }).tap()
    await page.getByRole("menuitemradio", { name: "Images" }).tap()
    await files.getByRole("button", { name: "Filter" }).tap()
    await expect(
      page.getByRole("menuitemradio", { name: "Images" })
    ).toHaveAttribute("aria-checked", "true")
  })

  test("closing Search clears the name it filtered by", async ({ page }) => {
    await signInAsDev(page, ownAccount())
    await sendAFile(page)
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    const files = filesDialog(page)
    await files.getByRole("button", { name: "Search" }).tap()
    await files
      .getByRole("searchbox", { name: "Search files" })
      .fill("zzz-none")
    await expect(files).toContainText("No file name holds")
    await files.getByRole("button", { name: "Search" }).tap()
    await expect(files.getByRole("searchbox")).toHaveCount(0)
    await expect(files.getByRole("listitem").first()).toBeVisible()
  })

  test("a tap pops the tab's name up, and it goes after about a second", async ({
    page,
  }) => {
    await signInAsDev(page)
    await hydrated(page)
    const chat = page.getByRole("tab", { name: "Chat" })
    await chat.tap()
    const tip = page.locator("[data-slot=tab-tip]")
    await expect(tip).toHaveText("Chat")
    await expect(tip).toHaveCount(0, { timeout: 3000 })
  })

  test("the pill slides by translate alone, and not with Reduce Motion", async ({
    page,
  }) => {
    await signInAsDev(page)
    await hydrated(page)
    const pill = page.locator("[data-slot=tabs-indicator]").first()
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    await expect(filesDialog(page)).toBeVisible()
    await expect(pill).toHaveCSS("transition-property", /transform|translate/)
    await page.emulateMedia({ reducedMotion: "reduce" })
    await expect(pill).toHaveCSS("transition-property", "none")
  })

  test("is hidden while a field has focus, and back when it lets go", async ({
    page,
  }) => {
    await signInAsDev(page)
    await hydrated(page)
    const bars = page.getByRole("tablist", { name: "Chat or Files" })
    await expect(bars).toBeVisible()
    const box = page.getByRole("textbox", { name: "Message" })
    await box.focus()
    await expect(bars).toBeHidden()
    await box.blur()
    await expect(bars).toBeVisible()
  })

  // iOS gives focus back to the text box when the + chooser closes, without a keyboard: the bar stayed hidden and the composer two rows tall (#693). + still opens the chooser on one tap with the keyboard up.
  test("the bar returns when the + chooser is dismissed", async ({ page }) => {
    await signInAsDev(page)
    await hydrated(page)
    const bars = page.getByRole("tablist", { name: "Chat or Files" })
    const box = page.getByRole("textbox", { name: "Message" })
    await box.focus()
    await expect(bars).toBeHidden()
    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "Attach" }).tap()
    await chooser
    await box.focus()
    await page
      .locator("input[type=file]")
      .dispatchEvent("cancel", {}, { timeout: 5000 })
    await expect(box).not.toBeFocused()
    await expect(bars).toBeVisible()
  })

  test("a photo opened from Files covers the whole screen", async ({
    page,
  }) => {
    await signInAsDev(page, ownAccount())
    await sendAFile(page)
    await letGo(page)
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    const files = filesDialog(page)
    await files.locator("img").first().tap()
    const viewer = page.getByRole("dialog").and(page.locator("[data-viewer]"))
    await expect(viewer).toBeVisible()
    const box = await boxOf(viewer)
    expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, 390, 844])
  })
})

test.describe("at 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("a computer has no tab bar and keeps its Files row", async ({
    page,
  }) => {
    await signInAsDev(page)
    await hydrated(page)
    await expect(
      page.getByRole("tablist", { name: "Chat or Files" })
    ).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Files", exact: true })
    ).toBeVisible()
  })
})
