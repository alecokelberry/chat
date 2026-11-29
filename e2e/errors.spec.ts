import { expect, greeting, send, signInAsDev, test } from "./session"

// ⌘J (Ctrl+J elsewhere) starts a new chat from anywhere, and the error and
// not-found pages (src/components/error-page.tsx) show instead of a blank
// screen. A page that threw is made by failing the chat list's request,
// which every navigation inside the app asks for again.

test("⌘J starts a new chat from a saved chat", async ({ page }) => {
  await signInAsDev(page)
  await send(page, "Hello there")
  await expect(page).toHaveURL(/\/c\//)
  await expect(page.getByRole("article", { name: "Reply" })).toContainText(
    "Done."
  )

  await page.keyboard.press("ControlOrMeta+j")
  await expect(page).toHaveURL(/\/$/)
  await expect(greeting(page)).toBeVisible()
})

// Grok's tooltip: the label, then each key in its own keycap, ⌘ on a Mac
// and Ctrl elsewhere; screen readers hear aria-keyshortcuts instead.
test("New Chat's tooltip shows ⌘J as keycaps", async ({ page }) => {
  await signInAsDev(page)
  const newChat = page
    .getByRole("link", { name: "New Chat", exact: true })
    .first()
  await newChat.hover()
  const tip = page.getByRole("tooltip")
  await expect(tip).toContainText("New Chat")
  await expect(tip.locator("kbd")).toHaveText([/^(⌘|Ctrl)$/, "J"])
  await expect(newChat).toHaveAttribute("aria-keyshortcuts", /\+J$/)
})

// A well-formed id no chat has: a deleted chat's link.
const NO_SUCH_CHAT = "/c/6f1c2b9e-3d4a-4e5f-8a7b-0c9d1e2f3a4b"

for (const path of ["/nope", "/c/not-a-chat", NO_SUCH_CHAT]) {
  test(`${path} shows not found inside the shell`, async ({ page }) => {
    await signInAsDev(page)
    await page.goto(path)
    await expect(
      page.getByRole("heading", { name: "Not found." })
    ).toBeVisible()
    await expect(page).toHaveTitle("Not found – Chat")
    await expect(page.getByRole("navigation", { name: "Chats" })).toBeVisible()
    await page.getByRole("main").getByRole("link", { name: "New Chat" }).click()
    await expect(greeting(page)).toBeVisible()
  })
}

test("a chat just started never flashes Not found", async ({ page }) => {
  await signInAsDev(page)
  await send(page, "Hello")
  await expect(page.getByRole("article", { name: "Reply" })).toContainText(
    "Done.",
    { timeout: 15_000 }
  )
  await expect(page.getByRole("heading", { name: "Not found." })).toHaveCount(0)
})

test.describe("a page that throws", () => {
  // What the faked 500s cause: the failed requests, what they throw, and the
  // error page's own log of it.
  test.use({ allowedProblems: [/status of 500|Invariant failed|Page error/] })

  test("shows the error page, and Try again renders it again", async ({
    page,
  }) => {
    await signInAsDev(page)
    await send(page, "Make a chat to leave")
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
    await page.keyboard.press("ControlOrMeta+j")
    await expect(greeting(page)).toBeVisible()

    await page.route("**/_serverFn/**", (route) =>
      route.fulfill({ status: 500, body: "boom" })
    )
    // The Library's loader calls the server; a chat's link no longer does.
    await page
      .getByRole("navigation", { name: "Chats" })
      .getByRole("link", { name: "Library" })
      .click()
    await expect(
      page.getByRole("heading", { name: "Something went wrong." })
    ).toBeVisible()

    await page.unroute("**/_serverFn/**")
    await page.getByRole("button", { name: "Try again" }).click()
    await expect(
      page.getByRole("heading", { name: "Something went wrong." })
    ).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "Library" })).toBeVisible()
  })
})
