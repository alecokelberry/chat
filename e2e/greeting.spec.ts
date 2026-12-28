import { BASE_URL } from "../playwright.config"
import { devSignIn, expect, greeting, test } from "./session"

// A new chat greets the owner by their clock (src/lib/greeting.ts): the server renders the hour in the zone the browser saved in the `tz` cookie, "Hi, <name>" until there is one. The unit tests cover which words each hour gets; the server's clock can't be pinned, so these check the shape and the cookie.
const timed = /^Good (morning|afternoon|evening), Dev$/

test("with a saved time zone the server already renders a timed greeting", async ({
  page,
  context,
}) => {
  await context.addCookies([{ name: "tz", value: "Asia/Tokyo", url: BASE_URL }])
  await devSignIn(page)
  const html = await (await page.request.get("/")).text()
  expect(html).toMatch(/Good (morning|afternoon|evening), Dev/)
  expect(html).not.toContain("Hi, Dev")
})

test.describe("the first visit on a device", () => {
  test.use({ timezoneId: "Pacific/Auckland" })

  test("says Hi, then a timed greeting once the browser reports its zone, and saves it", async ({
    page,
    context,
  }) => {
    await devSignIn(page)
    expect(await (await page.request.get("/")).text()).toContain("Hi, Dev")
    await page.goto("/")
    await expect(greeting(page)).toHaveText(timed)
    const saved = (await context.cookies()).find((c) => c.name === "tz")
    expect(saved?.value).toBe("Pacific/Auckland")
    const render = await (await page.request.get("/")).text()
    expect(render).toMatch(/Good (morning|afternoon|evening), Dev/)
  })
})
