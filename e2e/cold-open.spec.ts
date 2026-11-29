import type { Browser, Page } from "@playwright/test"

import { expect, replies, send, signInAsDev, test, unique } from "./session"

// A saved chat opened cold (a link, a reload, the Home Screen app): its
// messages and the reply chunk start downloading before the page has
// hydrated, not one step after another (docs/decisions.md). The page's own
// resource timings say when each began; a script on the page notes when
// hydration ended (the agent bridge sees the controls).

const MESSAGES = /\/api\/chats\/[0-9a-f-]{36}\/get-messages/
const viewport = { width: 390, height: 844 }

test.use({ viewport })

/** Opens `path` in a fresh context (cold cache) signed in as `page`. */
async function coldOpen(browser: Browser, page: Page, path: string) {
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport,
    baseURL: test.info().project.use.baseURL,
  })
  const cold = await context.newPage()
  await cold.addInitScript(() => {
    const timer = setInterval(() => {
      if ("agent" in window && window.agent.snapshot().length > 0) {
        Reflect.set(window, "hydratedAt", performance.now())
        clearInterval(timer)
      }
    }, 2)
  })
  const fetches: string[] = []
  cold.on("request", (request) => {
    if (MESSAGES.test(request.url())) fetches.push(request.url())
  })
  await cold.goto(path)
  await cold.waitForFunction(() => Reflect.has(window, "hydratedAt"))
  await cold.waitForLoadState("networkidle")
  return { context, cold, fetches }
}

/** When each matching resource began, and when hydration ended, in ms. */
const startsOf = (cold: Page, pattern: string) =>
  cold.evaluate((source) => {
    const re = new RegExp(source)
    const starts = performance
      .getEntriesByType("resource")
      .filter((entry) => re.test(entry.name))
      .map((entry) => entry.startTime)
    return {
      starts,
      hydratedAt: Number(Reflect.get(window, "hydratedAt")),
    }
  }, pattern)

test("a saved chat's messages and reply chunk start before hydration ends, the messages once", async ({
  page,
  browser,
}) => {
  await signInAsDev(page)
  await send(page, unique("Cold open"))
  await expect(replies(page)).toContainText("Done.")
  const path = new URL(page.url()).pathname
  const { context, cold, fetches } = await coldOpen(browser, page, path)
  try {
    await expect(replies(cold)).toContainText("Done.")
    const messages = await startsOf(cold, MESSAGES.source)
    const reply = await startsOf(cold, "/assets/reply-[\\w-]+\\.js")
    expect(messages.starts).toHaveLength(1)
    expect(messages.starts[0]).toBeLessThan(messages.hydratedAt)
    expect(reply.starts[0]).toBeLessThan(reply.hydratedAt)
    expect(fetches).toHaveLength(1)
  } finally {
    await context.close()
  }
})

test("a chat that isn't listed gets no preload and shows Not found", async ({
  page,
}) => {
  await signInAsDev(page)
  const fetched: string[] = []
  page.on("request", (request) => {
    if (MESSAGES.test(request.url())) fetched.push(request.url())
  })
  const response = await page.goto("/c/6f1c2b9e-3d4a-4e5f-8a7b-0c9d1e2f3a4b")
  expect(await response?.text()).not.toContain("get-messages")
  await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible()
  expect(fetched).toEqual([])
})
