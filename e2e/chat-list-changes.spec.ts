import type { Page } from "@playwright/test"

import { expect, send, settled, signInAsDev, test } from "./session"

// The chat list's pending pins and renames
// (src/lib/chat/list-changes.ts) in a real browser, on the mock model.

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Chats" })
const menu = (page: Page) => page.getByRole("menu")

async function startChat(page: Page, text: string) {
  await signInAsDev(page)
  await send(page, text)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Talking to the mock model"
  )
}

// Pin, then Unpin at once, while a list load that read the server before
// either is still on its way. That load holds "unpinned", which is what the
// Unpin change says, so dropping the change on it let the next load, read
// between the two writes, show the chat pinned again for a moment: Today,
// Pinned, Today, Pinned, Today. The change must stay until its own write
// has finished (src/lib/chat/list-changes.ts).
test("a pin and an unpin don't flick back when an older load lands", async ({
  page,
}) => {
  await startChat(page, "Pin and unpin through an old load")
  const path = new URL(page.url()).pathname
  const row = sidebar(page)
    .getByRole("listitem")
    .filter({ has: page.locator(`a[href="${path}"]`) })
  const group = (name: string) =>
    sidebar(page).getByRole("region", { name }).locator(`a[href="${path}"]`)
  // What each held request waits for, and what has reached the route.
  const oldLoad = Promise.withResolvers<void>()
  const pinWrite = Promise.withResolvers<void>()
  const unpinWrite = Promise.withResolvers<void>()
  let loads = 0
  let writes = 0
  await page.route(/\/_serverFn\//, async (route) => {
    if (route.request().method() === "GET") {
      loads += 1
      if (loads > 1) return route.continue()
      // The first load from now on reads the server at once and lands later.
      const response = await route.fetch()
      await oldLoad.promise
      return route.fulfill({ response })
    }
    writes += 1
    await (writes === 1 ? pinWrite : unpinWrite).promise
    return route.continue()
  })
  // Another tab renames the chat; the chat's agent tells this tab to load
  // the list again, and that is the load held above.
  const other = await page.context().newPage()
  await other.goto(path)
  await other.getByRole("button", { name: "Chat actions" }).click()
  await other.getByRole("menuitem", { name: "Rename" }).click()
  await other.keyboard.type("Renamed in another tab")
  await other.keyboard.press("Enter")
  await expect.poll(() => loads).toBe(1)
  await other.close()
  await page.evaluate((href) => {
    const seen: string[] = []
    Object.assign(window, { seen })
    const look = () => {
      const row = document.querySelector(`nav a[href="${href}"]`)
      const group = row?.closest("section")?.querySelector("h2")?.textContent
      if (typeof group === "string" && seen.at(-1) !== group) seen.push(group)
      requestAnimationFrame(look)
    }
    look()
  }, path)
  // Pin, then Unpin, both held on their way to the server.
  await row.hover()
  await row.getByRole("button", { name: /^Actions for / }).click()
  await menu(page).getByRole("menuitem", { name: "Pin" }).click()
  await expect(group("Pinned")).toBeVisible()
  await row.hover()
  await row.getByRole("button", { name: /^Actions for / }).click()
  await menu(page).getByRole("menuitem", { name: "Unpin" }).click()
  await expect(group("Today")).toBeVisible()
  await expect.poll(() => writes).toBe(2)
  // The old load lands, which says "unpinned"; then the Pin is written and
  // the list loads, which says "pinned"; then the Unpin is written.
  oldLoad.resolve()
  await settled(page)
  pinWrite.resolve()
  await expect.poll(() => loads).toBeGreaterThan(1)
  await settled(page)
  unpinWrite.resolve()
  await settled(page)
  await expect(group("Today")).toBeVisible()
  const seen = await page.evaluate(() => Reflect.get(window, "seen"))
  expect(seen).toEqual(["Today", "Pinned", "Today"])
  await page.unrouteAll({ behavior: "ignoreErrors" })
})
