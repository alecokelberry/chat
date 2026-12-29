// The phone's tab bar: Chat and Files under the composer. Files is a full screen with a large title and round Search and filter buttons, the bar under it; Chat or Back returns.
import { readFileSync } from "node:fs"

import type { Locator, Page } from "@playwright/test"

import {
  closeKeyboard,
  expect,
  fakeKeyboard,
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

  const bar = (page: Page) =>
    page.getByRole("tablist", { name: "Chat or Files" })

  test("sits under the composer on a new chat and a saved one, and the drawer has no Files row", async ({
    page,
  }) => {
    await signInAsDev(page)
    await hydrated(page)
    await expectBarUnder(page)
    await send(page, unique("Tab bar"))
    await expectBarUnder(page)
    const drawer = await openDrawer(page)
    await expect(drawer.getByRole("button", { name: "Files" })).toHaveCount(0)
  })

  test("Files opens full screen under a large title with the bar below, and Chat closes it", async ({
    page,
  }) => {
    await signInAsDev(page)
    await sendAFile(page)
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    const files = filesDialog(page)
    await expect(files).toBeVisible()
    await expect(files.locator("[data-slot=files-title]")).toBeVisible()
    await expect(files.getByRole("button", { name: "Search" })).toBeVisible()
    await expect(files.getByRole("button", { name: "Filter" })).toBeVisible()
    const screen = await files.boundingBox()
    expect(screen?.width).toBe(390)
    const inside = files.getByRole("tablist", { name: "Chat or Files" })
    await expect(inside).toBeVisible()
    await expect(inside.getByRole("tab", { name: "Files" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    await inside.getByRole("tab", { name: "Chat" }).tap()
    await expect(files).toHaveCount(0)
    await overlaysGone(page)
    await expect(page.getByRole("tab", { name: "Chat" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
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
    await signInAsDev(page)
    await pick(page, [
      {
        name: `Canyon-${unique("f").slice(2)}.jpg`,
        mimeType: "image/jpeg",
        buffer: readFileSync("e2e/fixtures/small.jpg"),
      },
    ])
    await send(page, unique("Photo"))
    await expect(replies(page)).toHaveText([/Done\.$/])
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
    await signInAsDev(page)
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

  test("is hidden while the keyboard is open", async ({ page }) => {
    await signInAsDev(page)
    await hydrated(page)
    await expect(bar(page)).toBeVisible()
    await fakeKeyboard(page, 450)
    await expect(bar(page)).toBeHidden()
    await closeKeyboard(page)
    await expect(bar(page)).toBeVisible()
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
