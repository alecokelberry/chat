import { gzipSync } from "node:zlib"

import type { Browser, Page, Response } from "@playwright/test"

import { expect, hydrated, send, signInAsDev, test } from "./session"

// A size budget for each page's first load: the JavaScript a cold phone
// (390 wide) downloads, gzipped, summed over every script the page fetches
// until the network goes quiet. The server's own compression doesn't
// matter: each script's body is gzipped here, so the number is the same on
// any machine. Each budget sits just above today's size, so a heavy import
// (all of Shiki loaded eagerly, say) fails here. Raising one is a choice:
// put the reason in the commit. Run with BUNDLE_REPORT=1 to print sizes.
// Work the app defers to idle time (src/lib/idle.ts preloads the chat
// screen and the highlighter) never fires here, since it isn't first load.

const KB = 1024

// Today's sizes, rounded up by about 5%. Raised Nov 27 for ui-sdk beta.19,
// which adds about 20 KB to a first load (measured: sign-in 250 KB, a new
// chat 332, a saved chat 730; the budgets were 240, 330 and 720). Alec's
// call: he wants the latest ui-sdk. A new chat's raised Nov 28 to 360 for
// Private (#295): ui-sdk's Toggle, about 2.6 KB, which a new chat needs at
// once (measured 352). A saved chat dropped to 654 KB when math rendering
// (KaTeX, 76 KB) became a chunk that loads only for a reply with math
// (reply-math.ts), so its budget came down to match. A new chat's rose to
// 388 Nov 29 (measured 379) for its warm connection (#342): the Agents
// SDK's socket code, about 27 KB, now loads right after the page instead of
// at idle (the chat screen needs it next anyway), in a chunk of its own so
// the first paint doesn't wait on it. Both came down Nov 29 when sign-out
// loaded the Better Auth client (with its passkey code) only when it runs:
// a new chat 379 to 365 KB, a saved chat 666 to 651. Sign-in's rose to 264
// Nov 30 for ui-sdk beta.20 (measured 262.8, under 1 KB more), then to 268
// Dec 3 for React Compiler (measured 264.8): its memo cache code adds about
// 2 KB to sign-in, 10 KB to a new chat and 14 KB to a saved chat, the last
// two still under their budgets.
// Dec 23, ui-sdk beta.26: sign-in rose to 276, a new chat to 402, a saved chat to 696
// (measured 274.8, 400.2 and 691: about 7 KB more in each, from core).
// Server functions with middleware (the signed-in guard, #503) add 1.2 KB to sign-in (measured 276.7): 278, and a new chat 404 to 406 (measured 404.1).
// Trace for a reply's steps (#441): a saved chat 696 to 697 (measured 696.01, 8 bytes over; the step moved from one file to Trace, Collapsible and step).
// The Budget page's removal (Dec 23) brought them down: sign-in 277, a new chat 401, a saved chat 693 (measured 274.5, 397.4 and 689.0).
// Dec 26, tightened after the code highlighter moved to a Worker and the redesign was undone: sign-in 274, a new chat 399, a saved chat 665 (measured 269.7, 394.8 and 660.0).
// Dec 29, selecting chats in the phone drawer (#686): a new chat 399 to 402 and a saved chat 665 to 668 (measured 400.9 and 666.8 with main's composer change: the round Checkbox, the selection header and its menu, which the drawer holds from the first load).
// Dec 29, the phone's Chat and Files tab bar (#682): ui-sdk's Tabs and its indicator join every signed-in first load, since the bar is on screen at once: a new chat 399 to 403 (measured 401.4, main 398.2), a saved chat 665 to 669. Together with selecting chats (measured 405.7 and 671.5): a new chat 407, a saved chat 673.
// Dec 30, one Chats heading in the phone drawer (#687) and the background flush (#686): a new chat 402 to 403 (measured 402.1, 73 bytes over).
const budgets = {
  "sign-in": 274,
  "a new chat": 407,
  "a saved chat": 673,
}

/** Strings only the sign-in code's scripts hold, one per package the client
 *  is made of: Better Auth's core, its passkey plugin and
 *  `@simplewebauthn/browser`. */
const AUTH_CLIENT = [
  "/get-session",
  "/passkey/generate-authenticate-options",
  "navigator.credentials.get",
]

const viewport = { width: 390, height: 844 }

test.use({ viewport })

/** Opens `url` in a fresh browser context (a cold cache) that keeps the
 *  signed-in cookies of `signedIn`, and returns the gzipped bytes of every
 *  script it fetched. */
async function firstLoadBytes(
  browser: Browser,
  baseURL: string | undefined,
  signedIn: Page,
  url: string
) {
  const context = await browser.newContext({
    storageState: await signedIn.context().storageState(),
    viewport,
    baseURL,
  })
  try {
    await context.addInitScript(() => {
      window.requestIdleCallback = () => 0
    })
    const page = await context.newPage()
    const sizes: Promise<number>[] = []
    const authClient: Promise<boolean>[] = []
    page.on("response", (response: Response) => {
      if (response.request().resourceType() !== "script") return
      if (response.status() >= 300 && response.status() < 400) return
      const body = response.body()
      sizes.push(body.then((bytes) => gzipSync(bytes, { level: 6 }).length))
      authClient.push(
        body.then((bytes) =>
          AUTH_CLIENT.some((marker) => bytes.includes(marker))
        )
      )
    })
    await page.goto(url)
    await page.waitForLoadState("networkidle")
    // Read every body before the context closes, or a pending one fails.
    const total = (await Promise.all(sizes)).reduce((a, b) => a + b, 0)
    if (process.env.BUNDLE_REPORT !== undefined)
      console.log(`${url}: ${total / KB} KB gzipped`)
    return { total, authClient: (await Promise.all(authClient)).includes(true) }
  } finally {
    await context.close()
  }
}

test("sign-in stays within its first-load budget", async ({
  page,
  browser,
  baseURL,
}) => {
  const load = await firstLoadBytes(browser, baseURL, page, "/sign-in")
  expect(load.total).toBeLessThan(budgets["sign-in"] * KB)
  // The page that signs in loads the Better Auth client: the check below
  // for the other pages can fail.
  expect(load.authClient).toBe(true)
})

test("a new chat and a saved chat stay within their first-load budgets, with no sign-in code", async ({
  page,
  browser,
  baseURL,
}) => {
  await signInAsDev(page)
  await send(page, "Size check")
  await expect(page.getByRole("article", { name: "Reply" })).toContainText(
    "Done."
  )
  const saved = page.url()
  const fresh = await firstLoadBytes(browser, baseURL, page, "/")
  expect(fresh.total).toBeLessThan(budgets["a new chat"] * KB)
  const old = await firstLoadBytes(browser, baseURL, page, saved)
  expect(old.total).toBeLessThan(budgets["a saved chat"] * KB)
  // Sign-out loads the Better Auth client when it runs, not with the page.
  expect(fresh.authClient).toBe(false)
  expect(old.authClient).toBe(false)
})

test("the chat screen's code loads while a new chat sits idle", async ({
  page,
  browser,
  baseURL,
}) => {
  await signInAsDev(page)
  // A cold cache, so the chunk can only come from the idle preload.
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport,
    baseURL,
  })
  try {
    const fresh = await context.newPage()
    const chatScreen = fresh.waitForRequest((request) =>
      /\/c\._id-[\w-]+\.js$/.test(request.url())
    )
    await fresh.goto("/")
    await chatScreen
  } finally {
    await context.close()
  }
})

test("the chat screen's code loads as the composer takes focus, before idle", async ({
  page,
  browser,
  baseURL,
}) => {
  await signInAsDev(page)
  // A cold cache and no idle time: only the focus can start it (#482).
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport,
    baseURL,
  })
  try {
    await context.addInitScript(() => {
      window.requestIdleCallback = () => 0
    })
    const fresh = await context.newPage()
    const chatScreen = fresh.waitForRequest(
      (request) => /\/c\._id-[\w-]+\.js$/.test(request.url()),
      { timeout: 10_000 }
    )
    await fresh.goto("/")
    await hydrated(fresh)
    await fresh.getByRole("textbox", { name: "Message" }).focus()
    await chatScreen
  } finally {
    await context.close()
  }
})
