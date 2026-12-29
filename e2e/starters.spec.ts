import { expect, send, signInAsDev, test } from "./session"

// The starters under a new chat's composer: a tap puts the words in the
// composer without sending, and they can be changed and sent as usual. They
// go once there's a draft, since the composer grows over their space, and
// come back when it's cleared. A phone has none (its new chat is the greeting and the composer); these run on a computer.

test.use({ viewport: { width: 1440, height: 900 } })

test("a starter fills the composer, and sends once Send is pressed", async ({
  page,
}) => {
  await signInAsDev(page)
  const field = page.getByRole("textbox", { name: "Message" })
  const starters = page.getByRole("list", { name: "Starters" })
  await expect(starters.getByRole("button")).toHaveCount(3)

  await starters.getByRole("button", { name: /news today/ }).click()
  await expect(field).toHaveValue("What's in the news today?")
  await expect(field).toBeFocused()
  await expect(page).toHaveURL(/\/$/)
  await expect(starters).toHaveCount(0)

  await send(page, "What's in the news today?")
  await expect(page).toHaveURL(/\/c\//)
})

test("the starters come back when the draft is cleared", async ({ page }) => {
  await signInAsDev(page)
  const field = page.getByRole("textbox", { name: "Message" })
  const starters = page.getByRole("list", { name: "Starters" })
  await field.fill("hello")
  await expect(starters).toHaveCount(0)
  await field.clear()
  await expect(starters).toBeVisible()
})

test("an agent can see the starters and use one", async ({ page }) => {
  await signInAsDev(page)
  const result = await page.evaluate(async () => {
    const { agent } = window
    const entries = agent.snapshot().filter((entry) => entry.offPage !== true)
    const labels = entries.map((entry) => entry.label)
    const ref =
      entries.find((entry) => entry.label?.includes("news today") === true)
        ?.ref ?? ""
    const used = await agent.act({
      steps: [{ ref, action: "press", args: [] }],
    })
    return { labels, used: used.ok, error: used.error?.message }
  })
  expect(result.labels).toContain("What's in the news today?")
  expect(result.labels).toContain("Explain how compound interest works")
  expect(result.labels).toContain("Write a script that renames files in bulk")
  expect(result.used, result.error).toBe(true)
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
    "What's in the news today?"
  )
})

// On a computer greeting, starters and composer share the middle of the column.
test("the starters sit above the composer and share the greeting's left edge", async ({
  page,
}) => {
  await signInAsDev(page)
  const starters = page.getByRole("list", { name: "Starters" })
  await expect(starters).toBeVisible()
  const form = await page.locator("form").boundingBox()
  const main = await page.locator("main").boundingBox()
  const box = await starters.boundingBox()
  const greeting = await page.getByRole("heading", { level: 1 }).boundingBox()
  if (!form || !main || !box || !greeting) throw new Error("missing box")
  expect(box.y + box.height).toBeLessThanOrEqual(form.y)
  const below = main.y + main.height - (form.y + form.height)
  expect(Math.abs(greeting.y - main.y - below)).toBeLessThanOrEqual(12)
  expect(Math.abs(greeting.x - box.x)).toBeLessThanOrEqual(1)
})

// A phone's new chat has no starters and a centered serif greeting under the accent mark, also with the phone turned.
for (const viewport of [
  { width: 390, height: 844 },
  { width: 700, height: 390 },
]) {
  test(`a phone has no starters and the greeting is centered at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await signInAsDev(page)
    await expect(page.getByRole("list", { name: "Starters" })).toBeHidden()
    const heading = page.getByRole("heading", { level: 1 })
    expect(
      await heading.evaluate((el) => getComputedStyle(el).fontFamily)
    ).toContain("Source Serif 4")
    const greeting = await heading.boundingBox()
    const form = await page.locator("form").boundingBox()
    const bar = await page
      .getByRole("button", { name: /sidebar/i })
      .first()
      .boundingBox()
    if (!greeting || !form || !bar) throw new Error("missing box")
    const top = bar.y + bar.height
    // The mark and the greeting together sit in the middle of the space between the header and the composer.
    const mark = await page
      .locator("main span.text-send svg")
      .first()
      .boundingBox()
    if (!mark) throw new Error("no mark")
    const block = (mark.y + greeting.y + greeting.height) / 2
    expect(Math.abs(block - (top + form.y) / 2)).toBeLessThanOrEqual(24)
    const mid = greeting.x + greeting.width / 2
    expect(Math.abs(mid - (form.x + form.width / 2))).toBeLessThanOrEqual(24)
  })
}
