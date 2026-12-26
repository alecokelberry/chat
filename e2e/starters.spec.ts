import { expect, send, signInAsDev, test } from "./session"

// The starters under a new chat's composer: a tap puts the words in the
// composer without sending, and they can be changed and sent as usual. They
// go once there's a draft, since the composer grows over their space, and
// come back when it's cleared.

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

// The starters sit above the composer: docked at the bottom on a phone, and on a computer greeting, starters and composer share the middle of the column.
for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(`the starters sit above the docked composer at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await signInAsDev(page)
    await expect(page.getByRole("list", { name: "Starters" })).toBeVisible()
    const form = await page.locator("form").boundingBox()
    const main = await page.locator("main").boundingBox()
    expect(form).not.toBeNull()
    expect(main).not.toBeNull()
    if (form === null || main === null) return
    const starters = await page
      .getByRole("list", { name: "Starters" })
      .boundingBox()
    expect(starters).not.toBeNull()
    if (starters === null) return
    expect(starters.y + starters.height).toBeLessThanOrEqual(form.y)
    const greeting = await page.getByRole("heading", { level: 1 }).boundingBox()
    expect(greeting).not.toBeNull()
    if (greeting === null) return
    const below = main.y + main.height - (form.y + form.height)
    if (viewport.width < 768) expect(below).toBe(24)
    else {
      // Centered: the gap above the greeting matches the gap below the composer, and the greeting and starters share a left edge.
      expect(Math.abs(greeting.y - main.y - below)).toBeLessThanOrEqual(12)
      expect(Math.abs(greeting.x - starters.x)).toBeLessThanOrEqual(1)
    }
  })
}

// On a phone the greeting is centered in the free space between the top and the starters (the starters stay flush above the composer), also with the phone turned.
for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`the greeting is centered above the starters at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await signInAsDev(page)
    const greeting = await page.getByRole("heading", { level: 1 }).boundingBox()
    const form = await page.locator("form").boundingBox()
    const starters = page.getByRole("list", { name: "Starters" })
    const bar = await page
      .getByRole("button", { name: /sidebar/i })
      .first()
      .boundingBox()
    expect(greeting).not.toBeNull()
    expect(form).not.toBeNull()
    expect(bar).not.toBeNull()
    if (greeting === null || form === null || bar === null) return
    const top = bar.y + bar.height
    const startersBox = await starters.boundingBox()
    const bottom = startersBox?.y ?? form.y
    const centre = greeting.y + greeting.height / 2
    expect(Math.abs(centre - (top + bottom) / 2)).toBeLessThanOrEqual(24)
    expect(greeting.y + greeting.height).toBeLessThanOrEqual(bottom)
    const mid = greeting.x + greeting.width / 2
    expect(Math.abs(mid - (form.x + form.width / 2))).toBeLessThanOrEqual(24)
  })
}
