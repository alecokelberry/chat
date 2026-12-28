import type { Page } from "@playwright/test"

import { expect, replies, send, settled, signInAsDev, test } from "./session"

// Where a chat sits when it opens or the phone turns (src/components/ui/message-scroller.tsx).

const TURNS = 6
// Long enough to wrap onto many lines, so a turn changes height when the width does.
const WORDS = "lorem ipsum dolor sit amet ".repeat(12)

async function seedChat(page: Page) {
  await signInAsDev(page)
  for (let i = 1; i <= TURNS; i++) {
    await send(page, `Question ${i} ${WORDS}`)
    await expect(replies(page)).toHaveCount(i)
    await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  }
  return page.url()
}

/** The first question in view and how far its top sits below the log's top. */
const firstInView = (page: Page) =>
  page.evaluate(() => {
    const log = document.querySelector("[role=log]")
    if (!log) return null
    const top = log.getBoundingClientRect().top
    const questions = [
      ...document.querySelectorAll('article[aria-label="Your message"]'),
    ]
    const index = questions.findIndex(
      (el) => el.getBoundingClientRect().bottom > top
    )
    const found = questions[index]
    return found
      ? {
          n: index + 1,
          offset: Math.round(found.getBoundingClientRect().top - top),
        }
      : null
  })

test("turning the phone keeps the chat where it was", async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 390, height: 500 })
  await seedChat(page)
  await page.reload()
  await expect(replies(page)).toHaveCount(TURNS)
  // Safari has no scroll anchoring; switch Chromium's off to see the same page.
  await page.addStyleTag({ content: "* { overflow-anchor: none !important }" })
  await page.getByRole("log").hover()
  await page.mouse.wheel(0, -500)
  await expect
    .poll(async () => (await firstInView(page))?.n)
    .toBeLessThan(TURNS)
  const before = await firstInView(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await settled(page)
  expect(await firstInView(page)).toEqual(before)
  await page.setViewportSize({ width: 390, height: 500 })
  await settled(page)
  expect(await firstInView(page)).toEqual(before)
})
