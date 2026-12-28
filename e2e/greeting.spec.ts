import { BASE_URL } from "../playwright.config"
import { expect, greeting, signInAsDev, test } from "./session"

// A new chat greets the owner by their clock (src/lib/greeting.ts): the server renders the hour in the zone the browser saved in the `tz` cookie, "Hi, <name>" until there is one. The unit tests cover the words and boundaries.
const timeOfDay = (zone: string) => {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: zone,
    }).format()
  )
  if (hour >= 5 && hour < 12) return "Good morning"
  return hour >= 12 && hour < 18 ? "Good afternoon" : "Good evening"
}

test.use({ timezoneId: "Asia/Tokyo" })

test("with a saved time zone the server already renders the right greeting", async ({
  page,
  context,
}) => {
  await context.addCookies([{ name: "tz", value: "Asia/Tokyo", url: BASE_URL }])
  await signInAsDev(page)
  const html = await (await page.request.get("/")).text()
  expect(html).toContain(`${timeOfDay("Asia/Tokyo")}, Dev`)
  await expect(greeting(page)).toHaveText(`${timeOfDay("Asia/Tokyo")}, Dev`)
})

test.describe("the first visit on a device", () => {
  test.use({ timezoneId: "Pacific/Auckland" })

  test("says Hi, then the timed greeting once the browser reports its zone, and saves it", async ({
    page,
    context,
  }) => {
    const signedIn = await page.request.post("/api/auth/dev-sign-in", {
      data: { as: String(test.info().parallelIndex) },
      headers: { origin: BASE_URL },
    })
    expect(signedIn.ok()).toBe(true)
    expect(await (await page.request.get("/")).text()).toContain("Hi, Dev")
    await signInAsDev(page)
    await expect(greeting(page)).toHaveText(
      `${timeOfDay("Pacific/Auckland")}, Dev`
    )
    const saved = (await context.cookies()).find((c) => c.name === "tz")
    expect(saved?.value).toBe("Pacific/Auckland")
    const render = await (await page.request.get("/")).text()
    expect(render).toContain(`${timeOfDay("Pacific/Auckland")}, Dev`)
  })

  test("a private chat keeps its title", async ({ page }) => {
    await signInAsDev(page)
    await page.goto("/private")
    await expect(
      page.getByRole("heading", { level: 1, name: "Private chat" })
    ).toBeVisible()
  })
})
