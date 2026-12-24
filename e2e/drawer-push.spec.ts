// The phone drawer: about 83% of the screen, the chat pushed aside (not dimmed), New Chat at the bottom beside the account button.
import { expect, openDrawer, signInAsDev, test } from "./session"

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

test("the drawer is 83% wide, pushes the chat aside and keeps New Chat at the bottom", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  const width = (await drawer.boundingBox())?.width ?? 0
  expect(width / 390).toBeCloseTo(0.83, 1)
  const opener = page.getByRole("button", { name: "Open sidebar" })
  await expect
    .poll(async () => (await opener.boundingBox())?.x ?? 0)
    .toBeGreaterThan(width)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390
  )

  const newChat = await drawer
    .getByRole("link", { name: "New Chat", exact: true })
    .boundingBox()
  const account = await drawer
    .getByRole("button", { name: "Dev", exact: true })
    .boundingBox()
  expect(newChat?.y ?? 0).toBeGreaterThan(844 - 120)
  expect(account?.x ?? 999).toBeLessThan(newChat?.x ?? 0)
})

test.describe("with Reduce Motion", () => {
  test.use({ reducedMotion: "reduce" })

  // The drawer fades, so the chat takes its place at once: it never sits part-way across.
  test("the chat moves aside at once, never part-way", async ({ page }) => {
    await signInAsDev(page)
    const x = () =>
      page.evaluate(() => {
        const outlet = document.querySelector('[data-slot="drawer-outlet"]')
        return outlet?.getBoundingClientRect().x ?? -1
      })
    const seen = await page.evaluateHandle(() => {
      const outlet = document.querySelector('[data-slot="drawer-outlet"]')
      const at = new Set<number>()
      const tick = () => {
        at.add(Math.round(outlet?.getBoundingClientRect().x ?? -1))
        requestAnimationFrame(tick)
      }
      tick()
      return at
    })
    await openDrawer(page)
    const open = await x()
    expect(open).toBeGreaterThan(300)
    await page.keyboard.press("Escape")
    await expect.poll(x).toBe(0)
    const places = await seen.evaluate((at) => [...at])
    expect(places.filter((at) => at !== 0 && Math.abs(at - open) > 1)).toEqual(
      []
    )
  })
})
