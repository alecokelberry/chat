import { expect, send, signInAsDev, test } from "./session"

// A chat row's preview (src/components/chat/chat-sidebar.tsx, src/lib/chat/preview.ts) on the mock
// model: the reply's first words sit under the title once the index has them.

test("a row shows where the chat left off, under its title", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "Preview me")
  const open = page
    .getByRole("navigation", { name: "Chats" })
    .locator("a[aria-current=page]")
  await expect(open).toContainText("Talking to the mock model")
  // The index is written after the reply, so the preview lands with the next list load.
  await page.reload()
  await expect(open).toContainText("This is the mock model talking")
})
