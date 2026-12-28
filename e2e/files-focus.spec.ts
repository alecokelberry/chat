import { readFileSync } from "node:fs"

import {
  expect,
  filesDialog,
  pick,
  replies,
  send,
  settled,
  signInAsDev,
  test,
  unique,
} from "./session"

// Files opened on a touch screen leaves focus off "Search files", so the keyboard stays down (#648). Chromium behaves the same with or without the fix (the bug is iOS's guess at how Files was opened after the keyboard's Done button), so this guards the rule; the iPhone Simulator checks the fix.
test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 390, height: 844 },
})

test("Files doesn't take focus into its search field on a touch screen", async ({
  page,
}) => {
  await signInAsDev(page)
  // The search field shows once there is a file to search.
  await pick(page, [
    {
      name: `Canyon-${unique("f").slice(2)}.jpg`,
      mimeType: "image/jpeg",
      buffer: readFileSync("e2e/fixtures/small.jpg"),
    },
  ])
  await expect(
    page.getByRole("list", { name: "Attached files" }).locator("img")
  ).toHaveCount(1)
  await send(page, unique("Photo"))
  await expect(replies(page)).toHaveText([/Done\.$/])
  await page.locator("#sidebar-trigger").tap()
  // Opened by a key, which ui-sdk answers by focusing the first field: the case it also gave after the keyboard's Done button.
  await page
    .getByRole("button", { name: "Files", exact: true })
    .and(page.locator(":visible"))
    .focus()
  await page.keyboard.press("Enter")
  await expect(filesDialog(page)).toBeVisible()
  const search = page.getByRole("searchbox", { name: "Search files" })
  await expect(search).toBeVisible()
  await settled(page)
  await expect(search).not.toBeFocused()
})
