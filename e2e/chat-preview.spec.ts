import { expect, send, sidebar, signInAsDev, test } from "./session"

// A chat row's preview (src/components/chat/chat-sidebar.tsx, src/lib/chat/preview.ts) on the mock
// model: the reply's first words sit under the title once the index has them.

test("a row shows where the chat left off, under its title", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "Preview me")
  const open = sidebar(page).locator("a[aria-current=page]")
  await expect(open).toContainText("Talking to the mock model")
  // The index is written after the reply, and the chat's tabs then reload the list.
  await expect(open).toContainText("This is the mock model talking")
})
