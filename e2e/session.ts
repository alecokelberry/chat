import { randomUUID } from "node:crypto"
import {
  test as base,
  expect,
  type FileChooser,
  type Locator,
  type Page,
  type Request,
} from "@playwright/test"

import { BASE_URL, E2E_SETUP_CODE } from "../playwright.config"

// What every e2e test shares: `test`/`expect` (specs import them from here; lint enforces it), sign-in, send, and the types of ui-sdk's agent bridge.
// `test` fails any test whose pages threw, logged an error or a ui-sdk warning (the test build keeps ui-sdk's development checks); list expected ones in `allowedProblems`.

export const test = base.extend<{
  allowedProblems: RegExp[]
  pageProblems: void
  stuckRequests: void
}>({
  // Each test counts against its own address (Cloudflare's header, which src/lib/auth/server.ts reads), so sign-in limits never cross tests.
  extraHTTPHeaders: [
    async ({ browserName: _browser }, use) => {
      const octet = () => Math.floor(Math.random() * 254) + 1
      await use({
        "cf-connecting-ip": `10.${octet()}.${octet()}.${octet()}`,
      })
    },
    { scope: "test" },
  ],
  allowedProblems: [[], { option: true }],
  pageProblems: [
    async ({ context, allowedProblems }, use) => {
      const problems: string[] = []
      context.on("weberror", (error) => {
        problems.push(`Uncaught: ${error.error().message}`)
      })
      context.on("console", (message) => {
        const text = message.text()
        const isProblem =
          message.type() === "error" ||
          (message.type() === "warning" && text.startsWith("[ui-sdk]"))
        if (isProblem) problems.push(`console.${message.type()}: ${text}`)
      })
      await use()
      const unexpected = problems.filter(
        (problem) => !allowedProblems.some((allowed) => allowed.test(problem))
      )
      expect(unexpected, "the page reported problems").toEqual([])
    },
    { auto: true },
  ],
  // A failed test gets the requests still waiting for an answer, and each page's address, attached: CI keeps no trace of a
  // first attempt, and a page stuck on a slow download shows nothing else (#472).
  stuckRequests: [
    async ({ context }, use, testInfo) => {
      const waiting = new Map<Request, number>()
      context.on("request", (request) => waiting.set(request, Date.now()))
      const done = (request: Request) => waiting.delete(request)
      context.on("requestfinished", done)
      context.on("requestfailed", done)
      await use()
      if (testInfo.status === testInfo.expectedStatus) return
      const now = Date.now()
      const lines = [
        ...context.pages().map((page) => `page ${page.url()}`),
        ...[...waiting].map(
          ([request, at]) =>
            `waiting ${Math.round((now - at) / 100) / 10} s: ${request.method()} ${request.url()}`
        ),
      ]
      await testInfo.attach("stuck-requests", { body: lines.join("\n") })
    },
    { auto: true },
  ],
})

export { expect }

export const sidebar = (page: Page) =>
  page.getByRole("navigation", { name: "Chats" })

export async function showAllChats(page: Page) {
  await expect(
    sidebar(page).getByRole("link", { name: "Seeded pinned" })
  ).toBeVisible()
  const more = sidebar(page).getByRole("button", { name: "Show more" })
  if ((await more.count()) > 0) await more.click()
  await expect(more).toHaveCount(0)
}

export const greeting = (page: Page) =>
  page.getByRole("heading", {
    name: /^(Good (morning|afternoon|evening)|Hi)\b/,
  })

export const questions = (page: Page) =>
  page.getByRole("article", { name: "Your message" })

export const replies = (page: Page) =>
  page.getByRole("article", { name: "Reply" })

export async function expectSignedInAs(page: Page, name: string) {
  await expect(greeting(page)).toBeVisible()
  await expect(
    page
      .getByRole("navigation", { name: "Chats", includeHidden: true })
      .getByRole("button", { includeHidden: true })
      .filter({ hasText: new RegExp(`^\\s*\\S{0,2}\\s*${name}$`) })
  ).toBeAttached()
}

/** Waits until React has hydrated the page: a click or keystroke before that is lost. */
export async function hydrated(page: Page) {
  await page.waitForFunction(
    () => "agent" in window && window.agent.snapshot().length > 0
  )
}

export async function watchUnloads(page: Page) {
  await page.addInitScript(() => {
    addEventListener("beforeunload", () => {
      const n = Number(sessionStorage.getItem("e2e-unloads") ?? "0")
      sessionStorage.setItem("e2e-unloads", String(n + 1))
    })
  })
  return () =>
    page.evaluate(() => Number(sessionStorage.getItem("e2e-unloads") ?? "0"))
}

/** Waits until the page is still. Check that something did NOT happen after this, never after a fixed sleep. */
export async function settled(page: Page) {
  await hydrated(page)
  await page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    await frame()
    await frame()
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (a) =>
            a.playState === "running" &&
            a.timeline instanceof DocumentTimeline &&
            a.effect?.getComputedTiming().endTime !== Infinity
        )
        .map((a) => a.finished.catch(() => undefined))
    )
  })
}

/** Signs the page's context in as this worker's own Dev (dev+N@chat.test, seeded as in e2e/seed.sql) without opening a page; `as` picks another twin. */
export async function devSignIn(
  page: Page,
  as = String(test.info().parallelIndex)
) {
  const response = await page.request.post("/api/auth/dev-sign-in", {
    data: { as },
    // Better Auth refuses a POST without its own origin.
    headers: { origin: BASE_URL },
  })
  expect(response.ok(), await response.text()).toBe(true)
}

/** devSignIn, then opens a new chat. */
export async function signInAsDev(page: Page, as?: string) {
  await devSignIn(page, as)
  await page.goto("/")
  await hydrated(page)
  await expectSignedInAs(page, "Dev")
}

export async function addAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("WebAuthn.enable")
  const { authenticatorId } = await cdp.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    }
  )
  return { cdp, authenticatorId }
}

export async function signInAsOwner(page: Page) {
  const authenticator = await addAuthenticator(page)
  await page.goto(`/setup#${E2E_SETUP_CODE}`)
  await hydrated(page)
  await page.getByRole("button", { name: "Add a passkey" }).click()
  await expectSignedInAs(page, "Alec Okelberry")
  await hydrated(page)
  return authenticator
}

/** Records how far ahead of now each animation's start time is set (ui-sdk #1085: WebKit draws from the first). */
export async function recordStartTimes(page: Page) {
  await page.addInitScript(() => {
    const own = Object.getOwnPropertyDescriptor(
      Animation.prototype,
      "startTime"
    )
    const leads: number[] = []
    Object.assign(window, { startTimeLeads: leads })
    Object.defineProperty(Animation.prototype, "startTime", {
      get(this: Animation) {
        return own?.get?.call(this)
      },
      set(this: Animation, time: number | null) {
        if (time !== null) leads.push(time - performance.now())
        own?.set?.call(this, time)
      },
    })
  })
}

export async function expectNoHeldStart(page: Page) {
  const leads: number[] = await page.evaluate(() =>
    "startTimeLeads" in window && Array.isArray(window.startTimeLeads)
      ? window.startTimeLeads
      : []
  )
  expect(leads.length).toBeGreaterThan(0)
  expect(Math.max(...leads)).toBeLessThanOrEqual(0)
}

/** Holds a finger on `target` past the long-press delay (500 ms) and lifts it, as a real touch does: Playwright has no long-press of its own. */
export async function longPress(page: Page, target: Locator) {
  const box = await target.boundingBox()
  if (box === null) throw new Error("longPress: the target has no box")
  const x = box.x + Math.min(box.width / 2, 120)
  const y = box.y + box.height / 2
  const client = await page.context().newCDPSession(page)
  const touch = (type: "touchStart" | "touchEnd") =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchStart" ? [{ x, y }] : [],
    })
  await touch("touchStart")
  // The hold itself, not a wait for the page: the menu opens at 500 ms.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 650)))
  await touch("touchEnd")
  await client.detach()
}

/** Chromium has no on-screen keyboard: this shortens the visual viewport to `height`, as iOS does, and tells the page. */
export async function fakeKeyboard(page: Page, height: number) {
  await page.evaluate((height) => {
    const visual = window.visualViewport
    if (visual === null) throw new Error("No visual viewport")
    Object.defineProperty(visual, "height", {
      value: height,
      configurable: true,
    })
    visual.dispatchEvent(new Event("resize"))
  }, height)
}

/** Puts the visual viewport back to the window's height, as when a keyboard closes. */
export async function closeKeyboard(page: Page) {
  await page.evaluate(() => {
    const visual = window.visualViewport
    if (visual === null) throw new Error("No visual viewport")
    Reflect.deleteProperty(visual, "height")
    visual.dispatchEvent(new Event("resize"))
  })
}

/** A popup or sheet that should sit clear of what opened it: the two boxes share no area. */
export async function expectClearOf(a: Locator, b: Locator) {
  const [boxA, boxB] = await Promise.all([a.boundingBox(), b.boundingBox()])
  if (boxA === null || boxB === null) throw new Error("expectClearOf: no box")
  const overlaps =
    boxA.x < boxB.x + boxB.width &&
    boxB.x < boxA.x + boxA.width &&
    boxA.y < boxB.y + boxB.height &&
    boxB.y < boxA.y + boxA.height
  expect(
    overlaps,
    `${JSON.stringify(boxA)} overlaps ${JSON.stringify(boxB)}`
  ).toBe(false)
}

/** A sheet or drawer that reaches the bottom of the window. */
export async function expectFillsScreen(locator: Locator) {
  await expect
    .poll(() =>
      locator.evaluate(
        (el) => window.innerHeight - el.getBoundingClientRect().bottom
      )
    )
    .toBeLessThanOrEqual(1)
}

/** Taps `item` once the sheet has finished sliding up: Playwright's own tap scrolls first, which the sheet reads as a swipe. */
/** Scrolls the drawer list to its end (rows there clear the bottom bar, which `scrollIntoViewIfNeeded` would leave them under) when `atEnd`, then waits for `row` to stop moving, so a long press lands on it. */
export async function restRow(row: Locator, atEnd: boolean) {
  if (atEnd) {
    // The oldest seeded chat sits at the end, behind "Show more" once other specs have added chats.
    const more = row
      .page()
      .getByRole("dialog", { name: "Chats" })
      .getByRole("button", { name: "Show more" })
    if ((await more.count()) > 0) await more.click()
    await row.evaluate((el) => {
      let parent = el.parentElement
      while (parent !== null && parent.scrollHeight <= parent.clientHeight)
        parent = parent.parentElement
      parent?.scrollTo(0, parent.scrollHeight)
    })
  }
  let top = -1
  await expect
    .poll(async () => {
      const before = top
      top = (await row.boundingBox())?.y ?? -2
      return top === before
    })
    .toBe(true)
}

export async function tapInSheet(sheet: Locator, item: Locator) {
  await expect
    .poll(() =>
      sheet.evaluate(
        (el) =>
          new Promise<boolean>((resolve) => {
            const still = () =>
              el
                .getAnimations({ subtree: true })
                .filter((animation) => animation.timeline === document.timeline)
                .every((animation) => animation.playState === "finished")
            let top = el.getBoundingClientRect().top
            let frames = 0
            const look = () => {
              const next = el.getBoundingClientRect().top
              frames = next === top && still() ? frames + 1 : 0
              top = next
              if (frames >= 5) resolve(true)
              else requestAnimationFrame(look)
            }
            requestAnimationFrame(look)
          })
      )
    )
    .toBe(true)
  const box = await item.boundingBox()
  if (box === null) throw new Error("The item has no box")
  await sheet
    .page()
    .touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
}

/** Opens a phone's chat drawer (by touch, unless the page has none) and returns it once it has slid in: a tap while it moves lands where its buttons are going, not where they are. */
export async function openDrawer(page: Page, { touch = true } = {}) {
  const open = page.getByRole("button", { name: "Open sidebar" })
  await (touch ? open.tap() : open.click())
  const drawer = page.getByRole("dialog", { name: "Chats" })
  await expect
    .poll(() =>
      drawer.evaluate((el) => el.style.getPropertyValue("--drawer-progress"))
    )
    .toBe("1")
  return drawer
}

export async function pickModel(page: Page, name: string) {
  const picker = page.getByRole("combobox", { name: "Model" })
  await picker.click()
  await expect(page.locator('[data-slot="select-content"]')).toHaveAttribute(
    "data-presentation",
    "popover"
  )
  await page.getByRole("option", { name }).click()
  await expect(picker).toContainText(name)
}

export const unique = (text: string) => `${text} ${randomUUID().slice(0, 8)}`

export const madeUpWord = () =>
  `zq${Array.from({ length: 8 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("")}`

export async function findWords(page: Page, text: string) {
  const dialog = page.getByRole("dialog", { name: "Search" })
  const field = page.getByRole("combobox", { name: "Search chats" })
  const messages = dialog.getByRole("group", { name: "Messages" })
  await expect(async () => {
    if ((await dialog.count()) === 0)
      await page.keyboard.press("ControlOrMeta+k")
    await field.fill("")
    await field.fill(text)
    await expect(messages.getByRole("option")).not.toHaveCount(0, {
      timeout: 2000,
    })
  }).toPass()
}

/** The tokens Settings › Usage counts toward a model. Other tests chat as the same Dev, so compare it, don't pin it. */
export async function tokensOf(page: Page, model: string) {
  const settings = page.getByRole("dialog", { name: "Settings" })
  await sidebar(page).getByRole("button", { name: "Dev", exact: true }).click()
  const usage = settings.getByRole("region", { name: "Usage" })
  await expect(usage.locator('[aria-busy="false"]')).toBeVisible()
  const row = usage
    .getByRole("list", { name: "Tokens by model" })
    .getByRole("listitem")
    .filter({ hasText: model })
  const text = (await row.count()) === 0 ? "0" : await row.innerText()
  await page.keyboard.press("Escape")
  await expect(settings).toBeHidden()
  return Number(/([\d,]+) tokens?$/.exec(text)?.[1]?.replaceAll(",", "") ?? 0)
}

/** Sends once the last reply is over: the composer ignores Enter while a reply streams, and the last word shows before the stream ends.
 *  From a new chat, it also waits for the chat screen's code, which the page loads once it's idle (src/routes/_app/route.tsx): a send
 *  moments after hydration, as no person types, would otherwise wait on that download, and the router keeps the new chat's page up
 *  until it lands (#472: over 10 s once on a busy runner). */
export async function send(page: Page, text: string) {
  const message = page.getByRole("textbox", { name: "Message" })
  await expect(
    page.getByRole("button", { name: "Stop", exact: true })
  ).toHaveCount(0)
  if (new URL(page.url()).pathname === "/")
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            performance
              .getEntriesByType("resource")
              .some((entry) => /\/c\._id-[\w-]+\.js$/.test(entry.name))
          ),
        { message: "the chat screen's code loads while the new chat is idle" }
      )
      .toBe(true)
  await message.fill(text)
  const touch = await page.evaluate(
    () => matchMedia("(pointer: coarse)").matches
  )
  if (touch) {
    await page.getByRole("button", { name: "Send", exact: true }).click()
  } else {
    await page.keyboard.press("Enter")
  }
  await expect(message).toHaveValue("")
}

declare global {
  interface Window {
    agent: AgentBridge
  }
}

type AgentBridge = {
  snapshot: () => {
    ref: string
    component: string
    label?: string
    offPage?: boolean
    confirm?: string
    buttons?: string[]
  }[]
  act: (plan: {
    steps: { ref: string; action: string; args: unknown[] }[]
  }) => Promise<{ ok: boolean; error?: { message: string } }>
  query: (options: { within?: string; text?: string }) => Promise<
    | { error: string }
    | {
        ref: string
        label?: string
        offPage?: boolean
        items: { value: unknown }[]
      }[]
  >
}

export async function pick(
  page: Page,
  files: Parameters<FileChooser["setFiles"]>[0]
) {
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "Attach" }).click()
  await (await chooser).setFiles(files)
}

export async function closeDeleteToast(page: Page) {
  const deleted = page.waitForResponse(
    (response) =>
      response.url().includes("/_serverFn/") &&
      response.request().method() === "POST"
  )
  await page.evaluate(() => window.toast.dismiss())
  expect((await deleted).ok()).toBe(true)
}

/** What the chat's agent holds: how many messages, or -1 while it is being wiped (it answers 500, or the wipe cuts its answer off). */
export const savedMessages = (page: Page, id: string) =>
  page.evaluate(async (id) => {
    try {
      const response = await fetch(`/api/chats/${id}/get-messages`)
      if (!response.ok) return -1
      const messages: unknown[] = await response.json()
      return messages.length
    } catch {
      return -1
    }
  }, id)

/** Starts deleting the chat at `path` from its row: hover, its …, Delete. The toast it leaves is the caller's. */
export async function deleteChatAt(page: Page, path: string) {
  const row = sidebar(page)
    .getByRole("listitem")
    .filter({ has: page.locator(`a[href="${path}"]`) })
  await row.hover()
  await row.getByRole("button", { name: /^Actions for / }).click()
  await page.getByRole("menu").getByRole("menuitem", { name: "Delete" }).click()
}

/** Files: a computer's dialog, or a phone's screen in the shell (a region). */
export const filesDialog = (page: Page) =>
  page
    .getByRole("dialog", { name: "Files" })
    .or(page.getByRole("region", { name: "Files" }))

/** Opens Files from the sidebar's "Files" row, or on a phone from the tab bar's Files tab, and returns the dialog. */
export async function openFiles(page: Page) {
  await hydrated(page)
  const tab = page.getByRole("tab", { name: "Files", exact: true })
  // A phone is narrower than 48rem; a window just resized to one takes a moment to swap the row for the tab.
  const phone = (page.viewportSize()?.width ?? 1280) < 768
  if (phone) await expect(tab).toBeVisible()
  if (phone) await tab.click()
  else
    await page
      .getByRole("button", { name: "Files", exact: true })
      .and(page.locator(":visible"))
      .click()
  const dialog = filesDialog(page)
  await expect(dialog).toBeVisible()
  return dialog
}

/** The full-screen dialog (image viewer or reader) opened over Files. */
export const viewerOf = (page: Page) =>
  page.getByRole("dialog").and(page.locator("[data-viewer]"))

/** Waits for a closed dialog's history entry to go (Back after Escape would otherwise race a navigation). */
export async function overlaysGone(page: Page) {
  await expect
    .poll(() => page.evaluate(() => history.state?.overlays ?? 0))
    .toBe(0)
}
