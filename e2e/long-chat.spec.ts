import { expect, replies, send, signInAsDev, test } from "./session"

// A long chat draws its last few messages first and the older ones right
// after (src/components/chat/thread.tsx). These watch the order the page
// fills in, not how long it takes.

const TURNS = 6

test("a long chat shows its last reply before the older turns, then all of them", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  await signInAsDev(page)
  for (let i = 1; i <= TURNS; i++) {
    await send(page, `Question ${i}`)
    await expect(replies(page)).toHaveCount(i)
    // The stream has ended and the reply is saved, so the reload below sees every turn.
    await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  }
  const url = page.url()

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
    // It still opens at the last question.
    await expect(
      fresh.getByText(`Question ${TURNS}`, { exact: true })
    ).toBeInViewport()
  } finally {
    await context.close()
  }
})
