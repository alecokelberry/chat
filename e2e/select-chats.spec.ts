// Selecting several chats in the phone drawer and deleting them together (src/components/chat/chat-sidebar.tsx, chat-list.tsx): one Undo toast, one held delete.
import type { Locator, Page } from "@playwright/test"

import {
  expect,
  expectClearOf,
  longPress,
  openDrawer,
  restRow,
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
async function startSelecting(
  page: Page,
  title: string,
  open?: Locator,
  atEnd = false
) {
  const drawer = open ?? (await openDrawer(page))
  const row = drawer.getByRole("link", { name: title }).first()
  await restRow(row, atEnd)
  await longPress(page, row)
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

test("a row keeps its size when selecting starts, and takes quick taps", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  const title = "Seeded for an agent"
  // Other specs in the same run add chats, which can push the seeded one behind "Show more".
  await expect(
    drawer.getByRole("link", { name: "Seeded pinned" })
  ).toBeVisible()
  const more = drawer.getByRole("button", { name: "Show more" })
  if ((await more.count()) > 0) await more.click()
  const measure = (row: Locator) =>
    row.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const text = el.querySelector("span")?.getBoundingClientRect()
      return [getComputedStyle(el).fontSize, box.height, text?.left]
    })
  const before = await measure(drawer.getByRole("link", { name: title }))
  await startSelecting(page, "Seeded pinned", drawer)
  const row = drawer
    .getByRole("checkbox", { name: title })
    .locator("xpath=ancestor::label")
  // The same type size, height and left edge; only the check is new (so the title has less room).
  expect(await measure(row)).toEqual(before)
  // iOS holds back a second quick tap on anything without this.
  await expect(row).toHaveCSS("touch-action", "manipulation")
})

test("Chats stays open while selecting, and what is ticked is what Delete takes", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await startSelecting(page, "Seeded pinned")
  await drawer.getByRole("button", { name: "Chats", exact: true }).click()
  await expect(
    drawer.getByRole("checkbox", { name: "Seeded for an agent" })
  ).toBeVisible()
  await drawer.getByRole("button", { name: "Selection options" }).click()
  await page.getByRole("menuitem", { name: "Select all", exact: true }).click()
  const boxes = drawer.getByRole("checkbox")
  const all = await boxes.count()
  await expect(drawer.getByRole("status")).toHaveText(`${all} selected`)
  await expect(drawer.getByRole("checkbox", { checked: true })).toHaveCount(all)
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
  // Undo is tapped with the drawer still open: the toast takes the tap, and the drawer stays.
  await toasts.getByRole("button", { name: "Undo" }).tap()
  await expect(drawer.getByRole("link", { name: TITLE })).toHaveCount(before)
  await expect(drawer).toBeVisible()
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

// The same held delete and toast as one chat's Delete in a row's menu: tapped with the drawer open, Undo runs and the drawer stays.
test("Undo after deleting one chat from the open drawer restores it and keeps the drawer", async ({
  page,
}) => {
  await twoChats(page)
  const drawer = await openDrawer(page)
  // One chat by its address, not by a count: other tests start and delete chats of Dev's meanwhile.
  const href = await drawer
    .getByRole("link", { name: TITLE })
    .first()
    .getAttribute("href")
  const row = drawer.locator(`a[href="${href}"]`)
  await longPress(page, row)
  const menu = page.getByRole("menu")
  await tapInSheet(menu, menu.getByRole("menuitem", { name: "Delete" }))
  const toasts = page.getByRole("region", { name: "Notifications" })
  await expect(toasts).toContainText("Chat deleted")
  await expect(row).toHaveCount(0)
  await toasts.getByRole("button", { name: "Undo" }).tap()
  await expect(row).toHaveCount(1)
  await expect(drawer).toBeVisible()
})

// A row's menu opens below a high row and above a low one; tapping Select at its on-screen centre ticks that row, not the item beside it (Pin, Rename).
for (const [where, title] of [
  ["below", "Seeded pinned"],
  ["above", "Seeded a month ago"],
] as const) {
  test(`Select in a menu that opens ${where} its row ticks only that row`, async ({
    page,
  }) => {
    await signInAsDev(page)
    const drawer = await startSelecting(
      page,
      title,
      undefined,
      where === "above"
    )
    await expect(drawer.getByRole("status")).toHaveText("1 selected")
    await expect(drawer.getByRole("checkbox", { name: title })).toBeChecked()
    await drawer.getByRole("button", { name: "Selection options" }).click()
    await page.getByRole("menuitem", { name: "Deselect all" }).click()
    await expect(drawer.getByRole("status")).toHaveText("0 selected")
    // Nothing was pinned or renamed on the way: the row is still listed under its name.
    await expect(drawer.getByRole("checkbox", { name: title })).toBeVisible()
  })
}

// Starting and ending selection shows the header over the top spacer, which must not move or resize the list (it would jump, and scrolled to its end leave the last row under the bar). The list's own box is compared, since other tests add and delete Dev's chats and so move rows inside it.
test("the list keeps its place when selection starts and ends", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  const list = drawer.getByRole("group", { name: "Chat list" })
  const before = await list.boundingBox()
  await startSelecting(page, "Seeded pinned", drawer)
  await expect(drawer.getByRole("status")).toHaveText("1 selected")
  await expect.poll(() => list.boundingBox()).toEqual(before)
  await drawer.getByRole("button", { name: "Done" }).click()
  await expect(drawer.getByRole("status")).toHaveCount(0)
  await expect.poll(() => list.boundingBox()).toEqual(before)
})

// The toast with Undo is the only way back from a delete, so it stays 10 s (a plain toast stays 5 s): still up and still able to undo at 7 s.
test("the Undo toast is still up, and still undoes, 7 s after a delete", async ({
  page,
}) => {
  await twoChats(page)
  const drawer = await startSelecting(page, TITLE)
  const rows = drawer.getByRole("checkbox", { name: TITLE })
  const before = await rows.count()
  await rows.nth(1).click()
  // The page's timers are the test's, from here, so the toast's 10 s pass at once.
  await page.clock.install()
  await drawer.getByRole("button", { name: "Delete" }).click()
  const toasts = page.getByRole("region", { name: "Notifications" })
  await expect(toasts).toContainText("Deleted 2 chats")
  await page.clock.runFor(7000)
  await expect(toasts).toContainText("Deleted 2 chats")
  await toasts.getByRole("button", { name: "Undo" }).tap()
  await expect(drawer.getByRole("link", { name: TITLE })).toHaveCount(before)
})

test("the Undo toast goes after 10 s and the chats are deleted", async ({
  page,
}) => {
  await twoChats(page)
  const drawer = await startSelecting(page, TITLE)
  const rows = drawer.getByRole("checkbox", { name: TITLE })
  const before = await rows.count()
  await rows.nth(1).click()
  await drawer.getByRole("button", { name: "Delete" }).click()
  const toasts = page.getByRole("region", { name: "Notifications" })
  await expect(toasts).toContainText("Deleted 2 chats")
  // Waits on the toast leaving (about 10 s), not on a fixed time.
  await expect(page.getByText("Deleted 2 chats")).toHaveCount(0, {
    timeout: 20000,
  })
  await expect(async () => {
    await page.reload()
    const after = await openDrawer(page)
    await expect(
      after.getByRole("link", { name: "Seeded pinned" })
    ).toBeVisible()
    await expect(after.getByRole("link", { name: TITLE })).toHaveCount(
      before - 2,
      { timeout: 500 }
    )
  }).toPass()
})

// iOS kills a backgrounded app without a pagehide: only visibilitychange to hidden comes first, so that must send the deletes and close the Undo toast.
test("going to the background sends the deletes and closes the Undo toast", async ({
  page,
}) => {
  await twoChats(page)
  const drawer = await startSelecting(page, TITLE)
  const rows = drawer.getByRole("checkbox", { name: TITLE })
  const before = await rows.count()
  await rows.nth(1).click()
  await drawer.getByRole("button", { name: "Delete" }).click()
  await expect(page.getByText("Deleted 2 chats")).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    })
    document.dispatchEvent(new Event("visibilitychange"))
  })
  await expect(page.getByText("Deleted 2 chats")).toHaveCount(0)
  await expect(async () => {
    await page.reload()
    const after = await openDrawer(page)
    await expect(
      after.getByRole("link", { name: "Seeded pinned" })
    ).toBeVisible()
    await expect(after.getByRole("link", { name: TITLE })).toHaveCount(
      before - 2,
      { timeout: 500 }
    )
  }).toPass()
})
