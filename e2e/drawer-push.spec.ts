// The phone drawer: about 83% of the screen, the page's own color, the chat pushed aside as a rounded card (not dimmed), and a bottom bar of account, Search and New Chat.
import type { Locator } from "@playwright/test"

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

async function boxOf(locator: Locator) {
  const found = await locator.boundingBox()
  if (found === null) throw new Error("no box")
  return found
}

test("the drawer is 83% wide, the page's color, and pushes the chat aside", async ({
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
  const color = (selector: string) =>
    page.evaluate(
      (css) => getComputedStyle(document.querySelector(css) ?? document.body),
      selector
    )
  const fill = (await color("[data-slot=drawer-content]")).backgroundColor
  expect(fill).toBe((await color("body")).backgroundColor)
  expect((await color("[data-slot=drawer-content]")).boxShadow).toBe("none")
})

test("the pushed chat is a rounded card with a hairline edge only while the drawer is open", async ({
  page,
}) => {
  await signInAsDev(page)
  const outlet = page.locator("[data-slot=drawer-outlet]")
  const look = () =>
    outlet.evaluate((el) => ({
      radius: getComputedStyle(el).borderTopLeftRadius,
      hairline: getComputedStyle(el, "::after").opacity,
    }))
  expect(await look()).toEqual({ radius: "0px", hairline: "0" })
  await openDrawer(page)
  await expect.poll(look).toEqual({ radius: "48px", hairline: "1" })
})

test("the bottom bar holds account, Search and New Chat over the home indicator", async ({
  page,
}) => {
  await signInAsDev(page)
  const drawer = await openDrawer(page)
  const account = drawer.getByRole("button", { name: "Dev", exact: true })
  const search = drawer.getByRole("button", { name: "Search", exact: true })
  const newChat = drawer.getByRole("button", { name: "New Chat", exact: true })
  const box = async (button: Locator) => {
    const found = await button.boundingBox()
    if (found === null) throw new Error("a bar button has no box")
    return found
  }
  const [a, s, n] = [await box(account), await box(search), await box(newChat)]
  expect(a.x + a.width).toBeLessThan(s.x)
  expect(s.x + s.width).toBeLessThan(n.x)
  for (const b of [a, s, n]) {
    expect(b.height).toBe(48)
    expect(b.y + b.height).toBeGreaterThan(844 - 24)
  }
  await expect(newChat).toHaveAttribute("aria-keyshortcuts", /Control\+J/)
  expect(a.width).toBe(48)
  expect(n.width).toBe(48)
  // The list scrolls clear of the bar.
  const bar = await drawer.locator("[data-slot=sidebar-bar]").boundingBox()
  const padding = await drawer
    .getByRole("group", { name: "Chat list" })
    .locator("[data-slot=scroll-area-content] > div")
    .evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom))
  expect(padding).toBeGreaterThanOrEqual(844 - (bar?.y ?? 0) - 40)
})

test("Search opens the Search screen, New Chat a new chat and the account button Settings", async ({
  page,
}) => {
  await signInAsDev(page)
  let drawer = await openDrawer(page)
  await expect(drawer.getByRole("button", { name: "Search" })).toHaveCount(1)
  await drawer.getByRole("button", { name: "Search", exact: true }).tap()
  await expect(page.getByRole("dialog", { name: "Search" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog", { name: "Search" })).toHaveCount(0)

  drawer = await openDrawer(page)
  await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0)

  // Settings opens over the drawer, which stays open beneath it.
  await drawer.getByRole("button", { name: "New Chat", exact: true }).tap()
  await page.getByRole("menuitem", { name: "New chat" }).tap()
  await expect(page).toHaveURL(/\/$/)
  await expect(drawer).toBeHidden()
})

test("New Chat opens a small menu with New chat and Private chat, each closing the drawer", async ({
  page,
}) => {
  await signInAsDev(page)
  const menu = page.getByRole("menu")
  const openMenu = async () => {
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "New Chat", exact: true }).tap()
    await expect(menu).toBeVisible()
    return drawer
  }
  let drawer = await openMenu()
  await expect(menu).toHaveAttribute("data-presentation", "popover")
  // It lands above the button, inside the screen and clear of it.
  const button = drawer.getByRole("button", { name: "New Chat", exact: true })
  await expectClearOf(menu, button)
  const [m, b] = [await boxOf(menu), await boxOf(button)]
  expect(m.y + m.height).toBeLessThanOrEqual(b.y)
  expect(m.x).toBeGreaterThanOrEqual(0)
  expect(m.x + m.width).toBeLessThanOrEqual(390)
  expect(m.y).toBeGreaterThanOrEqual(0)
  await expect(menu.getByRole("menuitem")).toHaveText([
    "New chat",
    "Private chat",
  ])
  await page.keyboard.press("Escape")
  await expect(menu).toHaveCount(0)
  await expect(drawer).toBeVisible()

  await drawer.getByRole("button", { name: "New Chat", exact: true }).tap()
  await page.mouse.click(300, 100)
  await expect(menu).toHaveCount(0)

  await drawer.getByRole("button", { name: "New Chat", exact: true }).tap()
  await menu.getByRole("menuitem", { name: "Private chat" }).tap()
  await expect(page).toHaveURL(/\/private$/)
  await expect(drawer).toBeHidden()

  drawer = await openDrawer(page)
  await drawer.getByRole("button", { name: "New Chat", exact: true }).tap()
  await menu.getByRole("menuitem", { name: "New chat" }).tap()
  await expect(page).toHaveURL(/\/$/)
  await expect(drawer).toBeHidden()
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

test("Settings still opens from the drawer after the message box was focused and left", async ({
  page,
}) => {
  await signInAsDev(page)
  await page.getByRole("textbox", { name: "Message" }).tap()
  await fakeKeyboard(page, 500)
  await page.getByRole("textbox", { name: "Message" }).blur()
  await closeKeyboard(page)
  const drawer = await openDrawer(page)
  await drawer.getByRole("button", { name: /Dev/ }).tap()
  const settings = page.getByRole("dialog", { name: "Settings" })
  await expect(settings).toBeVisible()
  // Nothing left the page inert behind it that the dialog doesn't own.
  await expect(
    settings.getByRole("heading", { name: "Settings" })
  ).toBeVisible()
})
