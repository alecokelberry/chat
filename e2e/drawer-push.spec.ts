// The phone drawer: about 83% of the screen, the chat pushed aside (not dimmed), New Chat at the bottom beside the account button.
import {
  closeKeyboard,
  expect,
  expectClearOf,
  expectFillsScreen,
  fakeKeyboard,
  openDrawer,
  signInAsDev,
  test,
} from "./session"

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

  const newChatLink = drawer.getByRole("link", {
    name: "New Chat",
    exact: true,
  })
  const accountButton = drawer.getByRole("button", { name: "Dev", exact: true })
  await expectClearOf(accountButton, newChatLink)
  const newChat = await newChatLink.boundingBox()
  const account = await accountButton.boundingBox()
  expect(newChat?.y ?? 0).toBeGreaterThan(844 - 120)
  expect(account?.x ?? 999).toBeLessThan(newChat?.x ?? 0)
})

// iOS 26 can leave the visual viewport short with no keyboard up (seen on an iPhone: the drawer ended 60% of the way down).
test("the drawer fills the screen with a short visual viewport and no field focused, and after a keyboard closes", async ({
  page,
}) => {
  await signInAsDev(page)
  await fakeKeyboard(page, 500)
  const drawer = await openDrawer(page)
  await expectFillsScreen(drawer)
  await page.keyboard.press("Escape")
  await expect(drawer).toBeHidden()
  await closeKeyboard(page)
  await openDrawer(page)
  await expectFillsScreen(drawer)
})

// iOS lifts a draggable link's row over the menu a long-press opens (seen on an iPhone: the menu's first item hidden).
test("a chat row can't be dragged, so a long-press lifts nothing over its menu", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  await expect(
    drawer.getByRole("listitem").getByRole("link").first()
  ).toHaveAttribute("draggable", "false")
})

// A phone turned sideways passes the computer breakpoint, which hides the drawer without closing it (#592).
test("an open drawer stays closed after turning the phone sideways and back", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(drawer).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole("button", { name: "Open sidebar" })).toBeVisible()
  await expect(drawer).toHaveCount(0)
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

// A finger that lands on a row and then drags the drawer is no longer pressing the row (#554).
test("a pressed chat row stops looking pressed once the touch drags the drawer", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  const row = drawer.getByRole("listitem").getByRole("link").first()
  const box = await row.boundingBox()
  if (box === null) throw new Error("the row has no box")
  const y = box.y + box.height / 2
  const client = await page.context().newCDPSession(page)
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x === undefined ? [] : [{ x, y }],
    })
  const background = () =>
    row.evaluate((el) => getComputedStyle(el).backgroundColor)
  const idle = await background()
  try {
    await touch("touchStart", 200)
    await expect.poll(background).not.toBe(idle)
    for (const x of [190, 170, 140, 100]) await touch("touchMove", x)
    await expect(drawer).toHaveAttribute("data-dragging", "")
    await expect.poll(background).toBe(idle)
  } finally {
    await touch("touchEnd")
    await client.detach()
  }
})
