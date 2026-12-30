import {
  closeKeyboard,
  expect,
  expectClearOf,
  expectFillsScreen,
  fakeKeyboard,
  filesDialog,
  hydrated,
  signInAsDev,
  test,
} from "./session"

// A phone turned sideways with its keyboard up: the app shell is only the strip above the keyboard (110px of 402 in the installed app), #647.
test.use({ hasTouch: true, isMobile: true })

test.describe("landscape, keyboard up", () => {
  test.use({ viewport: { width: 874, height: 402 } })

  test("the new chat keeps its composer in the strip and the sidebar stays whole", async ({
    page,
  }) => {
    await signInAsDev(page)
    await hydrated(page)
    const message = page.getByRole("textbox", { name: "Message" })
    await message.tap()
    await fakeKeyboard(page, 110)
    await expect(page.locator("html")).toHaveAttribute("data-keyboard-fit", "")
    await expect
      .poll(async () => (await message.boundingBox())?.y ?? 999)
      .toBeLessThan(110)
    const box = await message.boundingBox()
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(110)
    const sidebar = page.getByRole("navigation", { name: "Chats" })
    const newChat = sidebar.getByRole("link", { name: "New Chat" })
    const account = sidebar.getByRole("button", { name: /Dev/ })
    await expectClearOf(newChat, account)
    expect((await sidebar.boundingBox())?.height).toBeCloseTo(402, 0)
  })

  test("a saved chat keeps its composer in the strip", async ({ page }) => {
    await signInAsDev(page)
    await page.goto("/c/00000000-0000-4000-8000-000000000006")
    await hydrated(page)
    const message = page.getByRole("textbox", { name: "Message" })
    await message.tap()
    await fakeKeyboard(page, 110)
    await expect(page.locator("html")).toHaveAttribute("data-keyboard-fit", "")
    await expect
      .poll(async () => (await message.boundingBox())?.y ?? 999)
      .toBeLessThan(110)
    const box = await message.boundingBox()
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(110)
  })
})

// #647: after turning back to portrait iOS left a short visual viewport with the keyboard down, and Files drew in the top part only.
test.describe("portrait after landscape", () => {
  test.use({ viewport: { width: 402, height: 812 } })

  test("Files fills the screen when no field has focus", async ({ page }) => {
    await signInAsDev(page)
    await hydrated(page)
    await page.getByRole("tab", { name: "Files", exact: true }).tap()
    const dialog = filesDialog(page)
    await expect(dialog).toBeVisible()
    await fakeKeyboard(page, 340)
    // The tab bar sits at the window's bottom edge, under Files.
    await expectFillsScreen(
      page.getByRole("tablist", { name: "Chat or Files" }).locator("..")
    )
    await expect(dialog).toBeVisible()
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.documentElement.style.getPropertyValue("--keyboard-room")
        )
      )
      .toBe("0px")
    await closeKeyboard(page)
  })
})
