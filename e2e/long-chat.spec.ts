import type { Page } from "@playwright/test"

import { expect, replies, send, signInAsDev, test } from "./session"

// A long chat draws its last few messages first and the older ones right
// after (src/components/chat/thread.tsx). These watch the order the page
// fills in, not how long it takes.

const TURNS = 6

type Frame = { top: number | null; older: boolean }
declare global {
  interface Window {
    questionFrames?: Frame[]
  }
}

/** Signs in and has a TURNS-turn chat answered and saved; returns its URL. */
async function seedChat(page: Page) {
  await signInAsDev(page)
  for (let i = 1; i <= TURNS; i++) {
    await send(page, `Question ${i}`)
    await expect(replies(page)).toHaveCount(i)
    // The stream has ended and the reply is saved, so a reload sees every turn.
    await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  }
  return page.url()
}

const questionNumbers = (tree: string) =>
  [...tree.matchAll(/Question (\d+)/g)].map((m) => Number(m[1]))

test("a long chat shows its last reply before the older turns, then all of them", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const url = await seedChat(page)

  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    baseURL,
  })
  try {
    const fresh = await context.newPage()
    await fresh.addInitScript(() => {
      const counts: number[] = []
      Object.defineProperty(window, "replyCounts", { value: counts })
      new MutationObserver(() => {
        const n = document.querySelectorAll(
          'article[aria-label="Reply"]'
        ).length
        if (n !== counts.at(-1)) counts.push(n)
      }).observe(document, { childList: true, subtree: true })
    })
    await fresh.goto(url)
    await expect(replies(fresh)).toHaveCount(TURNS)
    await expect(fresh.getByText("Question 1", { exact: true })).toBeVisible()
    const counts: number[] = await fresh.evaluate(() =>
      Reflect.get(window, "replyCounts")
    )
    const firstWithReplies = counts.find((n) => n > 0)
    expect(firstWithReplies).toBeLessThan(TURNS)
    expect(counts.at(-1)).toBe(TURNS)
    // Every turn is in the page once, in order.
    await expect(fresh.getByRole("log").getByText(/^Question \d$/)).toHaveText(
      Array.from({ length: TURNS }, (_, i) => `Question ${i + 1}`)
    )
    // The accessibility tree has every turn, once and in order.
    const tree = await fresh.getByRole("log").ariaSnapshot()
    expect(questionNumbers(tree)).toEqual(
      Array.from({ length: TURNS }, (_, i) => i + 1)
    )
    // It still opens at the last question.
    await expect(
      fresh.getByText(`Question ${TURNS}`, { exact: true })
    ).toBeInViewport()
  } finally {
    await context.close()
  }
})

test("a question sent while the older turns fill in lands last, in order", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const url = await seedChat(page)

  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    baseURL,
  })
  try {
    const fresh = await context.newPage()
    // A slow CPU stretches the fill so the send usually lands while it runs; the fill can't be held, so this guards the order either way.
    const cdp = await context.newCDPSession(fresh)
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 12 })
    await fresh.goto(url)
    // At 12x slower, hydrating beside the other workers on a CI runner can pass the default 10 s.
    await expect(replies(fresh).first()).toBeVisible({ timeout: 30_000 })
    await send(fresh, "Question 7")
    await expect(replies(fresh)).toHaveCount(TURNS + 1)
    await expect(fresh.getByRole("button", { name: "Send" })).toBeVisible()
    const tree = await fresh.getByRole("log").ariaSnapshot()
    expect(questionNumbers(tree)).toEqual([1, 2, 3, 4, 5, 6, 7])
  } finally {
    await context.close()
  }
})

test("in a long chat a new question goes to the top and holds there while its reply streams", async ({
  page,
}) => {
  test.setTimeout(120_000)
  await seedChat(page)
  await page.reload()
  await expect(replies(page)).toHaveCount(TURNS)
  // Every frame from here to the end of the reply: where the newest question sits in the log, and whether an older one shows.
  await page.evaluate(() => {
    const recorded: Frame[] = []
    window.questionFrames = recorded
    const log = document.querySelector("[role=log]")
    const inView = (el: Element, box: DOMRect) => {
      const rect = el.getBoundingClientRect()
      return rect.bottom > box.top && rect.top < box.bottom
    }
    const tick = () => {
      if (log === null) return
      const box = log.getBoundingClientRect()
      const questions = [
        ...document.querySelectorAll('article[aria-label="Your message"]'),
      ]
      const newest = questions.at(-1)
      recorded.push({
        top:
          newest?.textContent.startsWith("Paced") === true
            ? Math.round(newest.getBoundingClientRect().top - box.top)
            : null,
        older: questions.slice(0, -1).some((el) => inView(el, box)),
      })
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await send(page, "Paced question (paced)")
  // Count the new reply too: the last of the seeded replies already says "Done.", so waiting on that alone could stop the sampler before the question is in the page.
  await expect(replies(page)).toHaveCount(TURNS + 1, { timeout: 20_000 })
  await expect(replies(page).last()).toContainText("Done.")
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  const frames = await page.evaluate(() => window.questionFrames ?? [])
  const tops = frames.flatMap((f) => (f.top === null ? [] : [f.top]))
  // The new question reaches the top (under the header padding)...
  expect(tops.at(-1)).toBeLessThanOrEqual(100)
  // ...once it is there, it never moves while the reply streams in...
  const settled = tops.findIndex((t) => t === tops.at(-1))
  expect([...new Set(tops.slice(settled))]).toHaveLength(1)
  // ...and no older question comes into view on the way.
  expect(frames.some((f) => f.top !== null && f.older && f.top <= 100)).toBe(
    false
  )
})
