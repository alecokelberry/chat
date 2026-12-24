import { deleteChatAt, expect, send, signInAsDev, test } from "./session"

// A delete waits on its Undo toast (src/components/chat/chat-list.tsx); leaving the page sends it.
test("a chat deleted, then reloaded while its Undo toast shows, stays deleted", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "Delete then reload")
  const path = new URL(page.url()).pathname
  await page.goto("/")
  await deleteChatAt(page, path)
  await expect(
    page.getByRole("region", { name: "Notifications" })
  ).toContainText("Chat deleted")
  const chats = page.getByRole("navigation", { name: "Chats" })
  // The page's last request deletes it, so it can land just after the reload's list.
  await expect(async () => {
    await page.reload()
    await expect(
      chats.getByRole("link", { name: /Seeded pinned/ }).first()
    ).toBeVisible()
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
  const path = new URL(page.url()).pathname
  const other = await page.context().newPage()
  await other.goto(path)
  const row = other
    .getByRole("navigation", { name: "Chats" })
    .locator(`a[href="${path}"]`)
  await expect(row).toBeVisible()
  await page.goto("/")
  await deleteChatAt(page, path)
  await page.evaluate(() => window.toast.dismiss())
  await expect(row).toHaveCount(0)
})
