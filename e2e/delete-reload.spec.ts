import {
  deleteChatAt,
  expect,
  send,
  showAllChats,
  signInAsDev,
  test,
} from "./session"

// The mock names every chat this (src/lib/ai/mock.ts): the title shows once the chat is named and listed.
const TITLE = "Talking to the mock model"

// A delete waits on its Undo toast (src/components/chat/chat-list.tsx); leaving the page sends it.
test("a chat deleted, then reloaded while its Undo toast shows, stays deleted", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "Delete then reload")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITLE)
  const path = new URL(page.url()).pathname
  await page.goto("/")
  await showAllChats(page)
  await deleteChatAt(page, path)
  await expect(
    page.getByRole("region", { name: "Notifications" })
  ).toContainText("Chat deleted")
  const chats = page.getByRole("navigation", { name: "Chats" })
  // The page's last request deletes it, so it can land just after the reload's list.
  await expect(async () => {
    await page.reload()
    await showAllChats(page)
    await expect(chats.locator(`a[href="${path}"]`)).toHaveCount(0, {
      timeout: 500,
    })
  }).toPass()
})

test("a chat deleted in one tab leaves another tab's sidebar", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "Delete in another tab")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITLE)
  const path = new URL(page.url()).pathname
  const other = await page.context().newPage()
  await other.goto(path)
  await showAllChats(other)
  const row = other
    .getByRole("navigation", { name: "Chats" })
    .locator(`a[href="${path}"]`)
  await expect(row).toBeVisible()
  await page.goto("/")
  await showAllChats(page)
  await deleteChatAt(page, path)
  await page.evaluate(() => window.toast.dismiss())
  await expect(row).toHaveCount(0)
})
