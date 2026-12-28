import {
  expect,
  greeting,
  hydrated,
  questions,
  send,
  settled,
  signInAsDev,
  test,
  unique,
} from "./session"

// ⌘J (Ctrl+J elsewhere) starts a new chat from anywhere, and the error and
// not-found pages (src/components/error-page.tsx) show instead of a blank
// screen. A page that threw is made by failing the chat list's request,
// which the app asks for again whenever the list changes.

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
    // A new chat changes the list, so the app asks the server for it again.
    await send(page, "Make a chat that fails")
    await expect(
      page.getByRole("heading", { name: "Something went wrong." })
    ).toBeVisible()

    await page.unroute("**/_serverFn/**")
    await page.getByRole("button", { name: "Try again" }).click()
    await expect(
      page.getByRole("heading", { name: "Something went wrong." })
    ).toHaveCount(0)
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
  })
})

// A saved chat whose messages can't load says so and offers Retry, instead of opening blank (#586).
test.describe("with a chat's messages failing", () => {
  test.use({ allowedProblems: [/ERR_FAILED/] })

  test("a chat that fails to load says so and Retry loads it", async ({
    page,
  }) => {
    await signInAsDev(page)
    const text = unique("Load me")
    await send(page, text)
    await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/)
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
    const path = new URL(page.url()).pathname
    const messages = /\/get-messages/
    let aborted = 0
    await page.route(messages, (route) => {
      aborted++
      return route.abort()
    })
    await page.goto(path)
    await hydrated(page)
    const alert = page.getByRole("alert")
    await expect(alert).toContainText("Couldn't load this chat.")
    // The load failed once; the socket's own refetch, which fires when it opens, must fail too before the network comes back, or it would load the chat under the Retry click.
    await expect.poll(() => aborted).toBe(2)
    await settled(page)
    await page.unroute(messages)
    await alert.getByRole("button", { name: "Retry" }).click()
    await expect(questions(page)).toHaveText([text])
    await expect(alert).toHaveCount(0)
  })
})
