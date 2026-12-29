import type { Page } from "@playwright/test"
import {
  closeDeleteToast,
  expect,
  send,
  signInAsDev,
  signInAsOwner,
  test,
} from "./session"

// The open chat's title, the chat's menu, at the top (src/routes/_app/c.$id.tsx,
// src/components/ui/header-title.tsx), on the mock model, which always
// names a chat TITLE (src/lib/ai/mock.ts). Rows named "Seeded …" come from
// e2e/seed.sql.

const TITLE = "Talking to the mock model"
// The owner's worst-case titles: long, one unbreakable word, and emoji
// with right-to-left text.
const WORST = [
  "An unreasonably long chat title that goes on and on and on and on and on and on and on and on",
  "SupercalifragilisticexpialidociousSupercalifragilisticexpialidociousSupercalifragilistic",
  "🦊🦊🦊 Emoji and 漢字 and العربية",
]

test("a chat shows New chat as its title until it has one, and its title after a reload too", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "Title me (paced)")
  const title = page.getByRole("heading", { level: 1 })
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible()
  // Lightning names the chat only once the reply is done. The paced reply
  // alone takes about 3.5 s here, so the default 5 s left a busy CI runner
  // too little room for it and the naming after.
  await expect(title).toHaveText("New chat")
  await expect(title).toHaveText(TITLE, { timeout: 15_000 })
  await page.reload()
  await expect(title).toHaveText(TITLE)
})

// The tab's title (each route's head()) follows the shown one: "New chat"
// until the model names the chat, then its name, then a rename.
test("the tab is titled after the page, and follows the chat's title", async ({
  page,
}) => {
  await signInAsDev(page)
  await expect(page).toHaveTitle("New chat – Chat")
  await send(page, "Title my tab (paced)")
  await expect(page).toHaveURL(/\/c\//)
  // Paced, so the reply and its naming can't finish before this looks.
  await expect(page).toHaveTitle("New chat – Chat")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITLE, {
    timeout: 15_000,
  })
  await expect(page).toHaveTitle(`${TITLE} – Chat`)

  await page.getByRole("button", { name: "Chat actions" }).click()
  await page.getByRole("menuitem", { name: "Rename" }).click()
  await page.getByRole("textbox", { name: "Chat title" }).fill("My tab")
  await page.keyboard.press("Enter")
  await expect(page).toHaveTitle("My tab – Chat")
  await page.reload()
  await expect(page).toHaveTitle("My tab – Chat")
})

async function openChat(page: Page, name: string, phone: boolean) {
  if (phone) await page.getByRole("button", { name: "Open sidebar" }).click()
  await page.getByRole("link", { name }).click()
  // The drawer pushes the page aside until it has closed.
  if (phone)
    await expect(page.getByRole("dialog", { name: "Chats" })).toBeHidden()
}

for (const width of [390, 1440]) {
  test(`worst-case titles stay on one line, clear of the buttons, at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await signInAsOwner(page)
    for (const name of WORST) {
      await openChat(page, name, width < 768)
      const title = page.getByRole("heading", { level: 1, name })
      await expect(title).toBeVisible()
      const box = await title.boundingBox()
      expect(box?.height).toBe(40)
      expect(box?.x).toBeGreaterThanOrEqual(width < 768 ? 64 : 16)
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width - 16)
    }
    // The sidebar button beside it still takes a tap.
    if (width < 768) {
      await page.getByRole("button", { name: "Open sidebar" }).click()
      await expect(page.getByRole("button", { name: "New Chat" })).toBeVisible()
    }
  })
}

test("the title is the chat's menu: Pin, Rename and Delete with Undo", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "Menu on the title")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITLE, {
    timeout: 15_000,
  })
  const actions = page.getByRole("button", { name: "Chat actions" })
  await expect(page.getByRole("button", { name: "Chat actions" })).toHaveCount(
    1
  )

  await actions.click()
  await page.getByRole("menuitem", { name: "Pin" }).click()
  await actions.click()
  await expect(page.getByRole("menuitem", { name: "Unpin" })).toBeVisible()
  await page.keyboard.press("Escape")

  await actions.click()
  await page.getByRole("menuitem", { name: "Rename" }).click()
  await page.getByRole("textbox", { name: "Chat title" }).fill("Renamed here")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Renamed here"
  )

  const path = new URL(page.url()).pathname
  await actions.click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  const toast = page
    .getByRole("region", { name: "Notifications" })
    .locator("[data-slot=toast]:not([data-ending-style])")
  await expect(toast).toContainText("Chat deleted")
  await toast.getByRole("button", { name: "Undo" }).click()
  await expect(toast).toHaveCount(0)
  await page.goto(path)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Renamed here"
  )

  // Leave the shared list as it was.
  await actions.click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await closeDeleteToast(page)
})
