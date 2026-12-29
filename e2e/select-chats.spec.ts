// Selecting several chats in the phone drawer and deleting them together (src/components/chat/chat-sidebar.tsx, chat-list.tsx): one Undo toast, one held delete.
import type { Page } from "@playwright/test"

import {
  expect,
  expectClearOf,
  longPress,
  openDrawer,
  send,
  signInAsDev,
  tapInSheet,
  test,
} from "./session"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

// The mock names every chat this (src/lib/ai/mock.ts).
const TITLE = "Talking to the mock model"

/** Starts two chats of Dev's, so there are rows to delete that no other test reads. */
async function twoChats(page: Page) {
  await signInAsDev(page)
  for (const text of ["First to select", "Second to select"]) {
    await send(page, text)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITLE)
    await page.goto("/")
  }
}

/** Opens the drawer and starts selecting from the first row named `title`. */
async function startSelecting(page: Page, title: string) {
  const drawer = await openDrawer(page)
  await longPress(page, drawer.getByRole("link", { name: title }).first())
  const menu = page.getByRole("menu")
  await tapInSheet(menu, menu.getByRole("menuitem", { name: "Select" }))
  return drawer
}

test("Select in a row's menu ticks that row; rows toggle; Select all and Deselect all; ✓ leaves", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await startSelecting(page, "Seeded pinned")
  const count = drawer.getByRole("status")
  await expect(count).toHaveText("1 selected")
  const ticked = drawer.getByRole("checkbox", { name: "Seeded pinned" })
  await expect(ticked).toBeChecked()
  await ticked.click()
  await expect(count).toHaveText("0 selected")
  await expect(drawer.getByRole("button", { name: "Delete" })).toBeDisabled()
  await drawer.getByRole("checkbox").nth(1).click()
  await expect(count).toHaveText("1 selected")
  // Tapping a row selects it; it does not open the chat.
  await expect(page).toHaveURL("/")

  await drawer.getByRole("button", { name: "Selection options" }).click()
  // The ⋯ menu opens below its button, on the screen and clear of the Delete button.
  const options = page.getByRole("menu")
  await expect(options).toBeVisible()
  await expectClearOf(options, drawer.getByRole("button", { name: "Delete" }))
  const box = await options.boundingBox()
  expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= 390).toBe(
    true
  )
  await page.getByRole("menuitem", { name: "Select all", exact: true }).click()
  const all = await drawer.getByRole("checkbox").count()
  await expect(count).toHaveText(`${all} selected`)
  await drawer.getByRole("button", { name: "Selection options" }).click()
  await page.getByRole("menuitem", { name: "Deselect all" }).click()
  await expect(count).toHaveText("0 selected")

  await drawer.getByRole("button", { name: "Done" }).click()
  await expect(drawer.getByRole("checkbox")).toHaveCount(0)
  await expect(drawer.getByRole("button", { name: "New Chat" })).toBeVisible()
})

test("closing the drawer leaves selection mode", async ({ page }) => {
  await signInAsDev(page)
  const drawer = await startSelecting(page, "Seeded pinned")
  await page.keyboard.press("Escape")
  await expect(drawer).toBeHidden()
  const again = await openDrawer(page)
  await expect(again.getByRole("checkbox")).toHaveCount(0)
})

test("Delete removes the ticked chats at once with one toast, and Undo brings them all back", async ({
  page,
}) => {
  await twoChats(page)
  const drawer = await startSelecting(page, TITLE)
  const rows = drawer.getByRole("checkbox", { name: TITLE })
  const before = await rows.count()
  await rows.nth(1).click()
  await expect(drawer.getByRole("status")).toHaveText("2 selected")
  await drawer.getByRole("button", { name: "Delete" }).click()
  const toasts = page.getByRole("region", { name: "Notifications" })
  await expect(toasts).toContainText("Deleted 2 chats")
  await expect(drawer.getByRole("link", { name: TITLE })).toHaveCount(
    before - 2
  )
  await expect(drawer.getByRole("checkbox")).toHaveCount(0)
  await toasts.getByRole("button", { name: "Undo" }).click()
  await expect(drawer.getByRole("link", { name: TITLE })).toHaveCount(before)
})

test("deleted chats stay deleted after the toast goes, including the open one", async ({
  page,
}) => {
  await twoChats(page)
  const first = await openDrawer(page)
  await first.getByRole("link", { name: TITLE }).first().tap()
  await expect(page).toHaveURL(/\/c\//)
  const drawer = await startSelecting(page, TITLE)
  const before = await drawer.getByRole("checkbox", { name: TITLE }).count()
  await drawer.getByRole("checkbox", { name: TITLE }).nth(1).click()
  await drawer.getByRole("button", { name: "Delete" }).click()
  await expect(
    page.getByRole("region", { name: "Notifications" })
  ).toContainText("Deleted 2 chats")
  // Deleting the open chat goes to a new chat.
  await expect(page).toHaveURL("/")
  // The page's last request sends the deletes, so one can land just after a reload's list.
  await expect(async () => {
    await page.reload()
    const after = await openDrawer(page)
    await expect(
      after.getByRole("link", { name: "Seeded pinned" })
    ).toBeVisible()
    await expect(after.getByRole("link", { name: TITLE })).toHaveCount(
      before - 2,
      {
        timeout: 500,
      }
    )
  }).toPass()
})
