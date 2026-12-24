// The phone drawer: about 83% of the screen, the chat pushed aside (not dimmed), New Chat at the bottom beside the account button.
import { expect, openDrawer, signInAsDev, test } from "./session"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

test("the drawer is 83% wide, pushes the chat aside and keeps New Chat at the bottom", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  const width = (await drawer.boundingBox())?.width ?? 0
  expect(width / 390).toBeCloseTo(0.83, 1)
  const opener = page.getByRole("button", { name: "Open sidebar" })
  await expect
    .poll(async () => (await opener.boundingBox())?.x ?? 0)
    .toBeGreaterThan(width)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390
  )

  const newChat = await drawer
    .getByRole("link", { name: "New Chat", exact: true })
    .boundingBox()
  const account = await drawer
    .getByRole("button", { name: "Dev", exact: true })
    .boundingBox()
  expect(newChat?.y ?? 0).toBeGreaterThan(844 - 120)
  expect(account?.x ?? 999).toBeLessThan(newChat?.x ?? 0)
})
