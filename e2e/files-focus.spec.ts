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

// Files opened on a touch screen leaves focus off "Search files", so the keyboard stays down (#648). On a phone the field now waits behind the Search button, which also ends the bug's cause; this guards the rule, and the iPhone Simulator checks it.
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
  // Opened by a key, which ui-sdk answers by focusing the first field: the case it also gave after the keyboard's Done button.
  await page.getByRole("textbox", { name: "Message" }).blur()
  await page.getByRole("tab", { name: "Files", exact: true }).focus()
  await page.keyboard.press("Enter")
  await expect(filesDialog(page)).toBeVisible()
  // The name field waits behind the Search button, so nothing can take focus as Files opens.
  await expect(page.getByRole("button", { name: "Search" })).toBeVisible()
  await settled(page)
  await expect(
    page.getByRole("searchbox", { name: "Search files" })
  ).toHaveCount(0)
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
    "INPUT"
  )
  // A tap on Search shows the field and focuses it.
  await page.getByRole("button", { name: "Search" }).tap()
  await expect(
    page.getByRole("searchbox", { name: "Search files" })
  ).toBeFocused()
})
