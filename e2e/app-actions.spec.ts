import type { Page } from "@playwright/test"

import {
  expect,
  replies,
  send,
  settled,
  signInAsDev,
  test,
  unique,
} from "./session"

// The model switching the theme when asked (src/lib/ai/app-action.ts, src/lib/chat/app-action.ts, thread.tsx), on the mock model:
// "switch to dark mode" makes it call changeSettings once (src/lib/ai/mock.ts). The change goes only to the tab that asked.

test.use({ colorScheme: "light" })

const scheme = (page: Page) => page.locator("html")

const stepTheme = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name })

/** D flips the theme from anywhere but a field. */
async function flipByHand(page: Page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
  })
  await page.keyboard.press("d")
}

test("asking for dark mode switches the theme and shows the step, as a first question too", async ({
  page,
}) => {
  await signInAsDev(page)
  await expect(scheme(page)).not.toHaveAttribute("data-color-scheme", "dark")
  await send(page, unique("Please switch to dark mode"))
  await expect(stepTheme(page, "Theme: light to dark")).toBeVisible()
  await expect(scheme(page)).toHaveAttribute("data-color-scheme", "dark")
  await expect(replies(page)).toHaveText("Done, the theme is dark.")

  // A follow-up in the same chat says what the theme was now, and goes back.
  await send(page, "Now switch to light mode")
  await expect(stepTheme(page, "Theme: dark to light")).toBeVisible()
  // Light on a light device is saved as "system".
  await expect(scheme(page)).not.toHaveAttribute("data-color-scheme", "dark")
})

test("a reload or reopening the chat repeats nothing", async ({ page }) => {
  await signInAsDev(page)
  await send(page, unique("Please switch to dark mode"))
  await expect(stepTheme(page, "Theme: light to dark")).toBeVisible()
  // The owner puts it back by hand; the old request must not undo that.
  await flipByHand(page)
  await expect(scheme(page)).not.toHaveAttribute("data-color-scheme", "dark")
  await page.reload()
  await expect(stepTheme(page, "Theme: light to dark")).toBeVisible()
  await settled(page)
  await expect(scheme(page)).not.toHaveAttribute("data-color-scheme", "dark")
})

test("a second tab on the chat is not told", async ({ page, context }) => {
  await signInAsDev(page)
  await send(page, unique("Hello"))
  await expect(replies(page)).toContainText("Done.")
  const other = await context.newPage()
  const heard: string[] = []
  other.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => heard.push(String(payload)))
  )
  await other.goto(page.url())
  await settled(other)
  await send(page, "Please switch to dark mode")
  await expect(stepTheme(page, "Theme: light to dark")).toBeVisible()
  await expect(replies(page).last()).toHaveText("Done, the theme is dark.")
  // The second tab's socket heard the reply but never the action.
  await expect.poll(() => heard.length).toBeGreaterThan(0)
  expect(heard.filter((frame) => frame.includes("app-action"))).toEqual([])
})

test("an ordinary question shows no theme step", async ({ page }) => {
  await signInAsDev(page)
  await send(page, "Hello")
  await expect(replies(page)).toContainText("Done.")
  await expect(stepTheme(page, /^Theme/)).toHaveCount(0)
})

test("a private chat isn't offered the tool", async ({ page }) => {
  await signInAsDev(page)
  await page.getByRole("button", { name: "Private chat" }).click()
  await expect(page).toHaveURL(/\/private$/)
  // The private screen is ready once its toggle shows pressed; a send before that is dropped (as private.spec waits).
  await expect(
    page.getByRole("button", { name: "Private chat" })
  ).toHaveAttribute("aria-pressed", "true")
  await send(page, "Please switch to dark mode")
  await expect(replies(page)).toContainText("Done.")
  await expect(stepTheme(page, /^Theme/)).toHaveCount(0)
  await expect(scheme(page)).not.toHaveAttribute("data-color-scheme", "dark")
})

test("Retry says the tab's theme as it is now", async ({ page }) => {
  await signInAsDev(page)
  await send(page, unique("Please switch to dark mode"))
  await expect(stepTheme(page, "Theme: light to dark")).toBeVisible()
  await flipByHand(page)
  await expect(scheme(page)).not.toHaveAttribute("data-color-scheme", "dark")
  await page.getByRole("button", { name: "Retry" }).click()
  await expect(scheme(page)).toHaveAttribute("data-color-scheme", "dark")
  await expect(stepTheme(page, "Theme: light to dark")).toBeVisible()
})
