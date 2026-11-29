import type { Page } from "@playwright/test"

import {
  expect,
  hydrated,
  replies,
  send,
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

test("a question sent before the chat's socket is up keeps its reply", async ({
  page,
}) => {
  test.setTimeout(60_000)
  // A slow phone: the question goes before the layout's socket has loaded, so the chat screen opens its own. The
  // layout's, arriving later, must not take its place mid-reply.
  await page.route(/chat-socket/, async (route) => {
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await route.continue()
  })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 12 })
  await signInAsDev(page)
  await send(page, unique("Cold (paced)"))
  await expect(replies(page)).toContainText("Done.", { timeout: 30_000 })
  await expect(page.getByRole("alert")).toHaveCount(0)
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
