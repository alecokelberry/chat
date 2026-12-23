import type { Page } from "@playwright/test"

import {
  expect,
  hydrated,
  questions,
  replies,
  send,
  settled,
  showAllChats,
  sidebar,
  signInAsDev,
  test,
  unique,
} from "./session"

// A new chat's connection opens as its page does (src/components/chat/
// warm-agent.tsx), so the first question goes over a socket that is up:
// proven by counting sockets, not by timing.

const CHAT_SOCKET = /\/api\/chats\/([0-9a-f-]{36})(?:[/?]|$)/

/** The chat ids of every chat socket the page opens, in order. */
function watchSockets(page: Page) {
  const ids: string[] = []
  page.on("websocket", (socket) => {
    const id = CHAT_SOCKET.exec(socket.url())?.[1]
    if (id !== undefined) ids.push(id)
  })
  return ids
}

test("a new chat's socket is open before Enter, and its first question uses it", async ({
  page,
}) => {
  const ids = watchSockets(page)
  await signInAsDev(page)
  await expect.poll(() => ids.length).toBe(1)
  await send(page, unique("Warm"))
  await expect(page).toHaveURL(new RegExp(`/c/${ids[0]}$`))
  await expect(replies(page)).toContainText("Done.")
  expect(ids).toEqual([ids[0]])
})

// The chat screen never opens a socket of its own, so Send waits for the
// layout's (#493): a question sent before one exists would die with the page.
test("Send waits until the chat's socket exists, then its question gets a reply", async ({
  page,
}) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(/chat-socket/, async (route) => {
    await held
    await route.continue()
  })
  await signInAsDev(page)
  const message = page.getByRole("textbox", { name: "Message" })
  await message.fill(unique("Socket not there yet"))
  const sendButton = page.getByRole("button", { name: "Send", exact: true })
  await expect(sendButton).toBeDisabled()
  await page.keyboard.press("Enter")
  await settled(page)
  await expect(page).toHaveURL(/\/$/)
  await expect(message).not.toHaveValue("")
  release()
  await expect(sendButton).toBeEnabled()
  await page.keyboard.press("Enter")
  await expect(replies(page)).toContainText("Done.")
  await expect(questions(page)).toHaveCount(1)
})

test("a chat opened by its address, with nothing connected yet, opens one socket", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, unique("Open by address"))
  await expect(replies(page)).toContainText("Done.")
  const path = new URL(page.url()).pathname
  const ids = watchSockets(page)
  await page.goto(path)
  await hydrated(page)
  await expect(replies(page)).toContainText("Done.")
  await expect(questions(page)).toHaveCount(1)
  await expect.poll(() => ids.length).toBe(1)
  expect(path).toContain(ids[0])
})

test("a reload mid-reply resumes it with the question once", async ({
  page,
}) => {
  await signInAsDev(page)
  const text = unique("Reload me (paced)")
  await send(page, text)
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/)
  const path = new URL(page.url()).pathname
  await expect(sidebar(page).locator(`a[href="${path}"]`)).toBeVisible()
  await page.reload()
  await expect(replies(page)).toContainText("Done.")
  await expect(questions(page)).toHaveText([text])
})

// Leaving the app while a socket is still connecting logs the browser's own
// "closed before receiving a handshake response".
test.describe("signing out", () => {
  test.use({ allowedProblems: [/closed before receiving a handshake/] })
  test("closes every chat socket", async ({ page }) => {
    const sockets: { closed: boolean }[] = []
    page.on("websocket", (socket) => {
      const entry = { closed: false }
      sockets.push(entry)
      socket.on("close", () => (entry.closed = true))
    })
    await signInAsDev(page)
    await send(page, unique("Sign out soon"))
    await expect(replies(page)).toContainText("Done.")
    await sidebar(page)
      .getByRole("button", { name: "Dev", exact: true })
      .click()
    await page.getByRole("menuitem", { name: "Sign out" }).click()
    await expect(page).toHaveURL(/\/sign-in$/)
    expect(sockets.length).toBeGreaterThan(0)
    await expect.poll(() => sockets.every((s) => s.closed)).toBe(true)
  })
})

test("a private chat's socket closes when its page is left", async ({
  page,
}) => {
  await signInAsDev(page)
  await page.getByRole("button", { name: "Private chat" }).click()
  await expect(page).toHaveURL(/\/private$/)
  await expect(
    page.getByRole("button", { name: "Private chat" })
  ).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByText("appear in your history")).toBeVisible()
  const sockets: { closed: boolean }[] = []
  page.on("websocket", (socket) => {
    const entry = { closed: false }
    sockets.push(entry)
    socket.on("close", () => (entry.closed = true))
  })
  await send(page, unique("Private socket"))
  await expect(replies(page)).toContainText("Done.")
  const privateOpen = sockets.filter((s) => !s.closed).length
  expect(privateOpen).toBeGreaterThan(0)
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(page).toHaveURL(/\/$/)
  await expect
    .poll(() => sockets.slice(0, privateOpen).every((s) => s.closed))
    .toBe(true)
})

test("a new chat left without sending adds nothing to the list", async ({
  page,
}) => {
  await signInAsDev(page)
  await showAllChats(page)
  const rows = sidebar(page).getByRole("link")
  const before = await rows.count()
  await page.goto("/library")
  await hydrated(page)
  await page.goto("/")
  await showAllChats(page)
  await expect(rows).toHaveCount(before)
})

test("each new chat warms a fresh id", async ({ page }) => {
  const ids = watchSockets(page)
  await signInAsDev(page)
  await send(page, unique("First"))
  await expect(replies(page)).toContainText("Done.")
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(page).toHaveURL(/\/$/)
  await expect.poll(() => new Set(ids).size).toBe(2)
})
