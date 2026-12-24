import type { Page } from "@playwright/test"

import {
  closeDeleteToast,
  expect,
  greeting,
  hydrated,
  questions,
  replies,
  send,
  settled,
  sidebar,
  signInAsDev,
  test,
  unique,
} from "./session"
import { CHATS_CHANGED } from "../src/lib/chat/events"

// Switching chats (src/lib/chat/messages-cache.ts): a chat's messages start
// loading when the pointer lands on a link to it, recently opened chats stay
// in memory, and the chat screen shows what it has at once instead of
// waiting for its socket. These tests prove the wait is gone by holding
// things back (the socket, the network), not by timing.

const MESSAGES = /\/api\/chats\/[0-9a-f-]{36}\/get-messages/

/** Starts a chat with `text`, answered, and returns its path. */
async function startChat(page: Page, text: string) {
  await send(page, text)
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/)
  await expect(replies(page)).toContainText("Done.")
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  return new URL(page.url()).pathname
}

/** A new chat's page (a full load, so the app has no chat in memory). */
async function freshHome(page: Page) {
  await page.goto("/")
  await hydrated(page)
}

const row = (page: Page, path: string) =>
  sidebar(page).locator(`a[href="${path}"]`)

/** Counts the get-messages requests the page makes for each chat. */
function countFetches(page: Page) {
  const counts = new Map<string, number>()
  page.on("request", (request) => {
    const id = MESSAGES.exec(request.url())?.[0]
    if (id !== undefined) counts.set(id, (counts.get(id) ?? 0) + 1)
  })
  return (path: string) =>
    [...counts]
      .filter(([url]) => url.includes(path.split("/").at(-1) ?? "?"))
      .reduce((sum, [, n]) => sum + n, 0)
}

test("a chat opens from the list with its socket held closed", async ({
  page,
}) => {
  await signInAsDev(page)
  const text = unique("Held socket")
  const path = await startChat(page, text)
  await freshHome(page)
  // Nothing answers on any chat's socket from here on.
  await page.routeWebSocket(/\/api\/chats\//, () => {})
  await row(page, path).click()
  await expect(questions(page)).toHaveText([text])
  await expect(replies(page)).toContainText("Done.")
})

test("hovering a chat's row loads its messages before any click", async ({
  page,
}) => {
  await signInAsDev(page)
  const path = await startChat(page, unique("Hover first"))
  await freshHome(page)
  const fetched = countFetches(page)
  await row(page, path).hover()
  await expect.poll(() => fetched(path)).toBe(1)
  await expect(page).toHaveURL(/\/$/)
  await row(page, path).click()
  await expect(replies(page)).toContainText("Done.")
  await settled(page)
  expect(fetched(path)).toBe(1)
})

test("going back to a chat asks for its messages once", async ({ page }) => {
  await signInAsDev(page)
  const path = await startChat(page, unique("Asked once"))
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()
  await startChat(page, unique("In between"))
  await settled(page)
  const fetched = countFetches(page)
  await row(page, path).click()
  await expect(page).toHaveURL(path)
  await expect(replies(page)).toContainText("Done.")
  await expect.poll(() => fetched(path)).toBeGreaterThan(0)
  await settled(page)
  expect(fetched(path)).toBe(1)
})

test.describe("with the network held", () => {
  // Each held request logs a failed load.
  test.use({ allowedProblems: [/ERR_FAILED/] })

  test("going back to a chat opened a moment ago shows it", async ({
    page,
  }) => {
    await signInAsDev(page)
    const first = unique("Back and forth one")
    const firstPath = await startChat(page, first)
    await page.getByRole("link", { name: "New chat" }).first().click()
    await expect(greeting(page)).toBeVisible()
    const secondPath = await startChat(page, unique("Back and forth two"))
    await row(page, firstPath).click()
    await expect(questions(page)).toHaveText([first])
    await row(page, secondPath).click()
    await expect(page).toHaveURL(secondPath)
    // Hold the network: the chat must come from memory.
    await page.route(MESSAGES, (route) => route.abort())
    await row(page, firstPath).click()
    await expect(questions(page)).toHaveText([first])
    await expect(replies(page)).toContainText("Done.")
  })

  test("a failed load shows the chat once the agent answers again", async ({
    page,
  }) => {
    await signInAsDev(page)
    const text = unique("Blip")
    const path = await startChat(page, text)
    await freshHome(page)
    let failures = 1
    await page.route(MESSAGES, (route) =>
      failures-- > 0 ? route.abort() : route.continue()
    )
    await row(page, path).click()
    await expect(questions(page)).toHaveText([text])
  })
})

test("a reply another tab added shows up after a fast open", async ({
  page,
  context,
}) => {
  await signInAsDev(page)
  const path = await startChat(page, unique("Two tabs"))
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()
  await startChat(page, unique("Elsewhere"))
  await row(page, path).click()
  await expect(replies(page)).toHaveCount(1)
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()

  // The other tab asks one more question in the first chat.
  const other = await context.newPage()
  await other.goto(path)
  await hydrated(other)
  const more = unique("Added in the other tab")
  await send(other, more)
  await expect(replies(other)).toHaveCount(2)

  // This one still holds the old chat in memory; the socket sync wins.
  await row(page, path).click()
  await expect(questions(page).last()).toHaveText(more)
  await expect(replies(page)).toHaveCount(2)
})

test("a reply still streaming when its chat opens keeps streaming", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, unique("Resume me (paced)"))
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/)
  const path = new URL(page.url()).pathname
  // Its row shows once the agent has the question. Stop alone isn't enough:
  // it shows with the question as soon as the chat opens, before the
  // socket is up and the question sent (#460), and leaving then loses it (#490).
  await expect(row(page, path)).toBeVisible()
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible()
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()
  await row(page, path).click()
  await expect(replies(page)).toContainText("Done.")
})

// A new chat's row comes from its agent saying the list changed, over the
// chat's socket (src/components/chat/warm-agent.tsx). Leaving the chat
// before that word arrives must not lose it: here every word is held until
// the tab is on a new chat's page.
test("a new chat left before its row arrives still gets its row", async ({
  page,
}) => {
  const held: (() => void)[] = []
  let holding = true
  await page.routeWebSocket(/\/api\/chats\//, (ws) => {
    const server = ws.connectToServer()
    server.onMessage((message) => {
      if (holding && message === CHATS_CHANGED)
        held.push(() => ws.send(message))
      else ws.send(message)
    })
  })
  // Routed first: the new chat's page opens its socket as it loads.
  await signInAsDev(page)
  await send(page, unique("Leave me early (paced)"))
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/)
  const path = new URL(page.url()).pathname
  await expect.poll(() => held.length).toBeGreaterThan(0)
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()
  holding = false
  held.forEach((release) => release())
  await expect(row(page, path)).toBeVisible()
  await expect(row(page, path)).not.toHaveText(/New chat/, { timeout: 20_000 })
})

/** Keeps every WebSocket the page opens connecting until `release` (a
 *  routed WebSocket reads as open at once, so it can't hold one back). Only
 *  what partysocket uses is there: listeners, send and close. */
async function holdSockets(page: Page) {
  await page.addInitScript(() => {
    const Real = window.WebSocket
    const held = new Set<() => void>()
    class Held extends EventTarget {
      static readonly CONNECTING = 0
      static readonly OPEN = 1
      static readonly CLOSING = 2
      static readonly CLOSED = 3
      readyState = 0
      binaryType: BinaryType = "blob"
      protocol = ""
      extensions = ""
      bufferedAmount = 0
      private socket?: WebSocket
      private readonly connect = () => this.open()
      constructor(
        readonly url: string,
        private readonly protocols?: string | string[]
      ) {
        super()
        held.add(this.connect)
      }
      private open() {
        held.delete(this.connect)
        const socket = new Real(this.url, this.protocols)
        socket.binaryType = this.binaryType
        this.socket = socket
        for (const type of ["open", "message", "close", "error"])
          socket.addEventListener(type, (event) => {
            this.readyState = socket.readyState
            this.dispatchEvent(
              event instanceof MessageEvent
                ? new MessageEvent("message", { data: event.data })
                : event instanceof CloseEvent
                  ? new CloseEvent("close", event)
                  : new Event(type)
            )
          })
      }
      send(data: string) {
        if (this.socket === undefined) throw new Error("still connecting")
        this.socket.send(data)
      }
      close(code?: number, reason?: string) {
        if (this.socket !== undefined) return this.socket.close(code, reason)
        held.delete(this.connect)
        this.readyState = 3
        this.dispatchEvent(
          new CloseEvent("close", { code: code ?? 1000, reason })
        )
      }
    }
    Object.assign(window, { WebSocket: Held })
    window.addEventListener("release-sockets", () => {
      Object.assign(window, { WebSocket: Real })
      for (const connect of held) connect()
    })
  })
  return () =>
    page.evaluate(() => window.dispatchEvent(new Event("release-sockets")))
}

// A new chat shows its question (and Stop) from the moment of Send, before
// its socket is up (#460). Leaving it then must not lose the question (#490).
test("a new chat left before its socket opens still sends its question", async ({
  page,
}) => {
  await signInAsDev(page)
  const release = await holdSockets(page)
  await freshHome(page)
  await send(page, unique("Leave me unsent"))
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/)
  const path = new URL(page.url()).pathname
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible()
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()
  await release()
  await expect(row(page, path)).toBeVisible()
  await row(page, path).click()
  await expect(replies(page)).toContainText("Done.")
})

test("switching chats asks the server for no chat list", async ({ page }) => {
  await signInAsDev(page)
  const first = await startChat(page, unique("List once one"))
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()
  const second = await startChat(page, unique("List once two"))
  const loads: string[] = []
  page.on("request", (request) => {
    // The layout's list call (getApp) is a GET server function; this page
    // makes no other.
    if (request.method() === "GET" && request.url().includes("/_serverFn/"))
      loads.push(request.url())
  })
  await row(page, first).click()
  await expect(page).toHaveURL(first)
  await row(page, second).click()
  await expect(page).toHaveURL(second)
  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()
  await settled(page)
  expect(loads).toEqual([])
})

test("a deleted chat is gone, not shown from memory", async ({ page }) => {
  await signInAsDev(page)
  const path = await startChat(page, unique("Delete from memory"))
  await page.getByRole("button", { name: "Chat actions" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await closeDeleteToast(page)
  await expect(row(page, path)).toHaveCount(0)
  await page.goto(path)
  await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible()
  await expect(questions(page)).toHaveCount(0)
})

test("after an Edit, going back to the chat shows the new version", async ({
  page,
}) => {
  await signInAsDev(page)
  const path = await startChat(page, unique("Before the edit"))
  await questions(page).first().hover()
  await page
    .getByRole("toolbar", { name: "Question actions" })
    .first()
    .getByRole("button", { name: "Edit message" })
    .click()
  const field = page.getByRole("textbox", { name: "Edit question" })
  const edited = unique("After the edit")
  await field.fill(edited)
  await page.keyboard.press("Enter")
  await expect(questions(page)).toHaveText([edited])
  await expect(replies(page)).toContainText("Done.")
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible()

  await page.getByRole("link", { name: "New chat" }).first().click()
  await expect(greeting(page)).toBeVisible()
  await row(page, path).click()
  await expect(questions(page)).toHaveText([edited])
})

// A follow-up pressed in a saved chat before its socket opens waits in the
// composer and goes once the socket is up; it isn't queued on a socket that
// leaving the chat would drop with it (#585).
test("a follow-up sent before the socket opens waits in the box", async ({
  page,
}) => {
  await signInAsDev(page)
  const path = await startChat(page, unique("Follow me"))
  const release = await holdSockets(page)
  await page.goto(path)
  await hydrated(page)
  const more = unique("Sent while connecting")
  const field = page.getByRole("textbox", { name: "Message" })
  await field.fill(more)
  await page.keyboard.press("Enter")
  await expect(field).toHaveValue(more)
  await expect(questions(page)).toHaveCount(1)
  await release()
  await expect(questions(page).last()).toHaveText(more)
  await expect(replies(page)).toHaveCount(2)
  await expect(field).toHaveValue("")
})

// Stop takes back a private chat's first question when its socket never opens (#587).
test("Stop takes back a question that could not connect", async ({ page }) => {
  await signInAsDev(page)
  const release = await holdSockets(page)
  await page.goto("/private")
  await hydrated(page)
  const text = unique("Never connects")
  const field = page.getByRole("textbox", { name: "Message" })
  await field.fill(text)
  await page.keyboard.press("Enter")
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible()
  await expect(page.getByRole("alert")).toContainText("Can't connect.", {
    timeout: 15_000,
  })
  await expect(page.getByText(/Thinking/)).toHaveCount(0)
  await page.getByRole("button", { name: "Stop" }).click()
  await expect(page.getByRole("alert")).toHaveCount(0)
  await expect(field).toHaveValue(text)
  // Nothing sends once the socket opens.
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  await release()
  await settled(page)
  await expect(questions(page)).toHaveCount(0)
  await expect(field).toHaveValue(text)
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect(questions(page)).toHaveCount(0)
})
