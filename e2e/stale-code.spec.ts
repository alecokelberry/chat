import type { Page } from "@playwright/test"

import { expect, greeting, hydrated, signInAsDev, test } from "./session"

// A tab left open across a deploy asks for lazy chunks the new build replaced (src/lib/stale-code.ts).
// The Settings chunk stands in: the app loads it when idle, so a 404 there is what an old tab sees.
// One failed load reloads the page once for the new build; a chunk that stays missing doesn't loop.

const SETTINGS_CHUNK = /\/assets\/settings-[\w-]+\.js$/

test.use({ allowedProblems: [/Failed to load resource|dynamically imported/] })

/** Fails the Settings chunk `times` times, then lets it through; returns the count of page loads. */
async function missChunk(page: Page, times: number) {
  let missed = 0
  let documents = 0
  await page.route(SETTINGS_CHUNK, (route) =>
    missed++ < times ? route.fulfill({ status: 404 }) : route.continue()
  )
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      documents++
  })
  return () => documents
}

test("a missing chunk reloads the page once, and the new build loads it", async ({
  page,
}) => {
  const loads = await missChunk(page, 1)
  await signInAsDev(page)
  await expect(greeting(page)).toBeVisible()
  await expect.poll(loads).toBeGreaterThanOrEqual(2)
  await hydrated(page)
  await page
    .getByRole("navigation", { name: "Chats" })
    .getByRole("button", { name: "Dev", exact: true })
    .click()
  await page.getByRole("menuitem", { name: "Settings" }).click()
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible()
})

test("a chunk that stays missing reloads once, not in a loop", async ({
  page,
}) => {
  const loads = await missChunk(page, Infinity)
  await signInAsDev(page)
  await expect(greeting(page)).toBeVisible()
  await expect.poll(loads).toBeGreaterThanOrEqual(2)
  const settled = loads()
  await page.waitForLoadState("networkidle")
  await expect(greeting(page)).toBeVisible()
  expect(loads()).toBe(settled)
})
