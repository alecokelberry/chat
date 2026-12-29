import type { Page } from "@playwright/test"

import {
  expect,
  expectNoHeldStart,
  hydrated,
  openDrawer,
  recordStartTimes,
  settled,
  signInAsDev,
  test,
  watchUnloads,
} from "./session"
import { bottomBar, statusBar, watchStatusBar } from "./status-bar"

// The account row (src/components/chat/account-row.tsx), which opens
// Settings, and the theme it switches (src/components/ui/preferences.tsx):
// the device's scheme followed live until Theme picks the other
// one (and again once Theme lands back on the device's), Theme flipping
// light and dark with the status bar following and
// no flash on a reload (the status bar's color included), Sign out landing
// on /sign-in, and on a phone a sheet that opens at once, with iOS's status
// bar (as e2e/status-bar.ts models it) following a Theme picked inside
// Settings over the drawer, in Safari and in the Home Screen app, with no reload.

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Chats" })
const accountRow = (page: Page) =>
  sidebar(page).getByRole("button", { name: "Dev", exact: true })
const settings = (page: Page) => page.getByRole("dialog", { name: "Settings" })
const theme = (page: Page, name: "Light" | "Dark") =>
  settings(page)
    .getByRole("radiogroup", { name: "Theme" })
    .getByRole("radio", { name })
/** On a phone, Theme is on Appearance's page: its row opens it. */
const openAppearance = async (page: Page) => {
  await settings(page)
    .getByRole("button", { name: /^Appearance/ })
    .tap()
  await expect(
    settings(page).getByRole("button", { name: "Back" })
  ).toBeVisible()
}
const darkTheme = (page: Page) => theme(page, "Dark")
const lightTheme = (page: Page) => theme(page, "Light")
const LIGHT = "rgb(249, 248, 247)"
const DARK = "rgb(30, 29, 29)"
// With the drawer and a sheet open the bar is the page color under their scrims (src/lib/scrim-status-bar.ts), darker than the page's.
const DARK_RED = 30
const red = (color: string) => Number(/rgb\((\d+)/.exec(color)?.[1])

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "light" })

  test("Theme flips light and dark and stays after a reload", async ({
    page,
  }) => {
    await signInAsDev(page)
    await accountRow(page).click()
    await expect(settings(page)).toContainText("Dev")
    await expect(settings(page)).toContainText(/dev\+\d+@chat\.test/)

    // Theme swaps the tags for fresh ones rather than editing them, which
    // the drawer would undo when it closes.
    const firstTag = await page
      .locator('meta[name="theme-color"]')
      .first()
      .elementHandle()
    await darkTheme(page).click()
    // It stays open, so the sun and moon can be seen trading places.
    await expect(settings(page)).toBeVisible()
    const html = page.locator("html")
    await expect(html).toHaveAttribute("data-color-scheme", "dark")
    // Both status bar colors point at the dark background.
    const statusBar = page.locator('meta[name="theme-color"]')
    await expect(statusBar.first()).toHaveAttribute("content", "#1e1d1d")
    await expect(statusBar.last()).toHaveAttribute("content", "#1e1d1d")
    expect(await firstTag.evaluate((tag) => tag.isConnected)).toBe(false)

    // A reload paints dark from the start: the page's background is dark
    // before any of the app's scripts have run.
    await page.addInitScript(() => {
      addEventListener("DOMContentLoaded", () => {
        Object.assign(window, {
          firstScheme: document.documentElement.dataset.colorScheme,
        })
      })
    })
    await page.reload()
    await expect(html).toHaveAttribute("data-color-scheme", "dark")
    const firstScheme = await page.evaluate(() =>
      "firstScheme" in window ? window.firstScheme : undefined
    )
    expect(firstScheme).toBe("dark")
    const background = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor
    )
    expect(background).toBe("rgb(30, 29, 29)")

    // The scheme above is set before React runs; a click needs it hydrated.
    await hydrated(page)
    await accountRow(page).click()
    await lightTheme(page).click()
    // Light is what the device shows, so the app follows it again.
    await expect(html).toHaveAttribute("data-color-scheme", "system")
  })

  test("the app follows the device's scheme live until Theme overrides it", async ({
    page,
  }) => {
    await signInAsDev(page)
    const html = page.locator("html")
    const background = () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    await expect(html).toHaveAttribute("data-color-scheme", "system")
    // The device goes dark at sunset: the page and its status bar follow.
    await page.emulateMedia({ colorScheme: "dark" })
    await expect.poll(background).toBe(DARK)
    // Light now differs from the device, so it's saved and sticks.
    await page.keyboard.press("d")
    await expect(html).toHaveAttribute("data-color-scheme", "light")
    await page.emulateMedia({ colorScheme: "light" })
    await page.emulateMedia({ colorScheme: "dark" })
    await expect.poll(background).toBe(LIGHT)
    // Back to dark, the device's own: it follows the device once more.
    await page.keyboard.press("d")
    await expect(html).toHaveAttribute("data-color-scheme", "system")
    await page.emulateMedia({ colorScheme: "light" })
    await expect.poll(background).toBe(LIGHT)
  })

  test("a saved theme colors the status bar before the app's scripts run", async ({
    page,
  }) => {
    // The phone is light; Dark is picked with the sign-in switch, so it's
    // saved the way ui-sdk saves it. After a reload with the app's own
    // scripts emptied, only the head's inline script can set the color.
    await page.goto("/sign-in")
    // A tap before React hydrates the switch is lost.
    await hydrated(page)
    await page.getByRole("button", { name: "Dark theme" }).click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-color-scheme",
      "dark"
    )
    await page.route("**/*.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body: "" })
    )
    await page.reload()
    const statusBar = page.locator('meta[name="theme-color"]')
    await expect(statusBar).toHaveCount(2)
    await expect(statusBar.first()).toHaveAttribute("content", "#1e1d1d")
    await expect(statusBar.last()).toHaveAttribute("content", "#1e1d1d")
  })

  test("the server writes the saved theme's status bar color, with no scripts", async ({
    browser,
  }) => {
    // An iPhone's Home Screen app reads theme-color once, as the page
    // loads, so it has to be right in the HTML: here with no scripts at
    // all, the phone light and Dark saved.
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      colorScheme: "light",
      javaScriptEnabled: false,
    })
    const page = await context.newPage()
    await page.goto("/sign-in")
    const statusBar = page.locator('meta[name="theme-color"]')
    await expect(statusBar.first()).toHaveAttribute("content", "#f9f8f7")
    await expect(statusBar.last()).toHaveAttribute("content", "#1e1d1d")
    await context.addCookies([
      { name: "theme", value: "dark", url: page.url() },
    ])
    await page.reload()
    await expect(statusBar).toHaveCount(2)
    await expect(statusBar.first()).toHaveAttribute("content", "#1e1d1d")
    await expect(statusBar.last()).toHaveAttribute("content", "#1e1d1d")
    await context.close()
  })

  test("the sign-in switch flips the theme, saves it in the cookie the server reads, and keeps it after a reload", async ({
    page,
    context,
  }) => {
    await page.goto("/sign-in")
    // A tap before React hydrates the switch is lost.
    await hydrated(page)
    await expect(page.locator("svg.lucide-message-circle")).toBeVisible()
    const html = page.locator("html")
    const toggle = page.getByRole("button", { name: "Dark theme" })
    await expect(toggle).toHaveAttribute("aria-pressed", "false")
    await toggle.click()
    await expect(html).toHaveAttribute("data-color-scheme", "dark")
    // One label in both states; the pressed state says which.
    await expect(toggle).toHaveAttribute("aria-pressed", "true")
    await expect
      .poll(async () =>
        (await context.cookies()).find((c) => c.name === "theme")
      )
      .toMatchObject({ value: "dark" })
    await page.reload()
    await expect(html).toHaveAttribute("data-color-scheme", "dark")
    await expect(
      page.getByRole("button", { name: "Dark theme" })
    ).toHaveAttribute("aria-pressed", "true")
  })

  test("D switches the theme, but not while typing", async ({ page }) => {
    await signInAsDev(page)
    await hydrated(page)
    const html = page.locator("html")
    await expect(html).toHaveAttribute("data-color-scheme", "system")
    await page.keyboard.press("d")
    await expect(html).toHaveAttribute("data-color-scheme", "dark")
    // Light is the device's own, so D lands back on following it.
    await page.keyboard.press("d")
    await expect(html).toHaveAttribute("data-color-scheme", "system")

    const message = page.getByRole("textbox", { name: "Message" })
    await message.click()
    await page.keyboard.type("dd")
    await expect(message).toHaveValue("dd")
    await expect(html).toHaveAttribute("data-color-scheme", "system")

    // Settings is a dialog: D does nothing under it, and its Theme control is the way.
    await message.blur()
    await accountRow(page).click()
    await expect(settings(page)).toBeVisible()
    await page.keyboard.press("d")
    await expect(html).toHaveAttribute("data-color-scheme", "system")
    await settings(page).getByRole("button", { name: "Close" }).click()
    await expect(settings(page)).toBeHidden()

    // Search is a dialog too, and D is typed into it.
    await page.keyboard.press("ControlOrMeta+k")
    const search = page.getByRole("combobox", { name: "Search chats" })
    await expect(search).toBeFocused()
    await page.keyboard.press("d")
    await expect(search).toHaveValue("d")
    await expect(html).toHaveAttribute("data-color-scheme", "system")
  })

  test("D snaps every color at once, with no ease from the old theme", async ({
    page,
  }) => {
    await signInAsDev(page)
    const toggle = sidebar(page).getByRole("button", { name: "Sidebar" })
    await expect(toggle).toBeVisible()
    // Read the toggle's ink the moment <html> turns dark, before any
    // transition could run: it must already be the new theme's.
    const atOnce = await toggle.evaluate(
      (el) =>
        new Promise<string>((resolve) => {
          new MutationObserver(() => {
            resolve(getComputedStyle(el).color)
          }).observe(document.documentElement, {
            attributeFilter: ["data-color-scheme"],
          })
          document.body.dispatchEvent(
            new KeyboardEvent("keydown", { key: "d", bubbles: true })
          )
        })
    )
    await settled(page)
    expect(await toggle.evaluate((el) => getComputedStyle(el).color)).toBe(
      atOnce
    )
  })

  test("Sign out lands on /sign-in", async ({ page }) => {
    await signInAsDev(page)
    await accountRow(page).click()
    await settings(page).getByRole("button", { name: "Sign out" }).click()
    await expect(page).toHaveURL(/\/sign-in$/)
    await page.goto("/")
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test("in the rail the row is the avatar alone, still named", async ({
    page,
  }) => {
    await signInAsDev(page)
    await sidebar(page).getByRole("button", { name: "Sidebar" }).click()
    await expect
      .poll(async () => (await accountRow(page).boundingBox())?.width)
      .toBe(36)
    expect((await accountRow(page).boundingBox())?.height).toBe(36)
    await accountRow(page).click()
    await expect(settings(page)).toContainText(/dev\+\d+@chat\.test/)
  })

  // ui-sdk's agent test: the row is a control an agent can find and press,
  // and Sign out asks first.
  test("an agent can open Settings from the account row", async ({ page }) => {
    await signInAsDev(page)
    const opened = await page.evaluate(async () => {
      const result = await window.agent.act({
        steps: [{ ref: "Dev", action: "press", args: [] }],
      })
      return result.ok
    })
    expect(opened).toBe(true)
    await expect(settings(page)).toBeVisible()
    await expect(
      settings(page).getByRole("button", { name: "Sign out" })
    ).toHaveAttribute("data-agent-confirm", /signs you out/i)
  })
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("the drawer's account row opens Settings as a sheet", async ({
    page,
  }) => {
    await recordStartTimes(page)
    // iOS Safari: navigator.standalone is there, and false.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { value: false })
    })
    await watchStatusBar(page)
    await signInAsDev(page)
    await expect.poll(() => statusBar(page)).toBe(LIGHT)
    const drawer = await openDrawer(page)
    await hydrated(page)
    await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
    await expect(settings(page)).toContainText(/dev\+\d+@chat\.test/)
    await expect(settings(page)).toHaveAttribute("data-presentation", "sheet")
    await expectNoHeldStart(page)

    // Theme sits in Appearance, below Account; scroll to it first, then tap
    // where it is once the sheet has slid up, as a finger would (Playwright's
    // own tap scrolls as it taps, which the sheet reads as a swipe).
    await expect
      .poll(() =>
        settings(page).evaluate((el) =>
          el.style.getPropertyValue("--drawer-progress")
        )
      )
      .toBe("1")
    await openAppearance(page)
    await darkTheme(page).scrollIntoViewIfNeeded()
    const box = await darkTheme(page).boundingBox()
    if (box === null) throw new Error("Theme has no box")
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.locator("html")).toHaveAttribute(
      "data-color-scheme",
      "dark"
    )

    // iOS 26 colors the bar from the top edge, and with the drawer over it
    // keeps the color it had: the strip, shown for a frame with the drawer
    // and settings hidden, has it take the new one, here under their scrims.
    await expect
      .poll(async () => red(await statusBar(page)))
      .toBeLessThan(DARK_RED)
    await expect(page.locator('[data-slot="status-bar-nudge"]')).toHaveCount(0)
    await expect(settings(page)).toBeVisible()
    await expect(drawer).toBeVisible()
    expect(red(await statusBar(page))).toBeLessThan(DARK_RED)

    // Closing both keeps it; D back to light (the
    // device's, so it follows the device again), with nothing open, too.
    // Escape steps out of Appearance's page first.
    await page.keyboard.press("Escape")
    await expect(
      settings(page).getByRole("button", { name: "Back" })
    ).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(settings(page)).toBeHidden()
    await page.keyboard.press("Escape")
    await expect(drawer).toBeHidden()
    expect(await statusBar(page)).toBe(DARK)
    await page.keyboard.press("d")
    await expect(page.locator("html")).toHaveAttribute(
      "data-color-scheme",
      "system"
    )
    await expect.poll(() => statusBar(page)).toBe(LIGHT)
  })

  test("in Safari, a theme change recolors the bottom toolbar too", async ({
    page,
  }) => {
    // Safari on iOS 26 tints its bottom toolbar from the bottom edge, by
    // the same rules as the status bar: the page's full-screen shell keeps
    // the old color, so the nudge needs a strip at the bottom as well.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { value: false })
    })
    await watchStatusBar(page)
    await page.goto("/sign-in")
    // A tap before React hydrates the switch is lost.
    await hydrated(page)
    const toggle = page.getByRole("button", { name: "Dark theme" })
    await expect(toggle).toBeVisible()
    await expect.poll(() => bottomBar(page)).toBe(LIGHT)
    await toggle.tap()
    await expect(page.locator("html")).toHaveAttribute(
      "data-color-scheme",
      "dark"
    )
    await expect.poll(() => bottomBar(page)).toBe(DARK)
    await expect.poll(() => statusBar(page)).toBe(DARK)
    await expect(page.locator('[data-slot="status-bar-nudge"]')).toHaveCount(0)
    await toggle.tap()
    await expect.poll(() => bottomBar(page)).toBe(LIGHT)
  })

  test("in the Home Screen app, Theme in the drawer recolors the bar with no reload", async ({
    page,
  }) => {
    // The bar follows the tap at once, with the drawer and Settings still
    // open and the draft untouched: the page never loads again.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { value: true })
      // What the top layer and focus were the moment the strip showed.
      const seen: string[] = []
      Object.assign(window, { nudgeSeen: seen })
      new MutationObserver((records) => {
        const added = records.flatMap((record) => [...record.addedNodes])
        const strip = added.some(
          (node) =>
            node instanceof HTMLElement &&
            node.dataset.slot === "status-bar-nudge"
        )
        if (!strip) return
        for (const el of document.querySelectorAll(
          '[data-slot="drawer-viewport"], [data-slot="dialog-viewport"]'
        )) {
          const style = getComputedStyle(el)
          const shown =
            style.display !== "none" && style.visibility === "visible"
          seen.push(
            `${el.matches(":popover-open") ? "top" : "lifted"} ${shown ? "shown" : "gone"}`
          )
        }
      }).observe(document, { childList: true, subtree: true })
      addEventListener(
        "click",
        () => Object.assign(window, { focusedAtTap: document.activeElement }),
        true
      )
    })
    await watchStatusBar(page)
    const unloads = await watchUnloads(page)
    await signInAsDev(page)
    await expect.poll(() => statusBar(page)).toBe(LIGHT)
    await page.getByRole("textbox", { name: "Message" }).fill("half a thought")
    const loads: string[] = []
    page.on("load", () => loads.push(page.url()))

    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
    const dark = darkTheme(page)
    await expect
      .poll(() =>
        settings(page).evaluate((el) =>
          el.style.getPropertyValue("--drawer-progress")
        )
      )
      .toBe("1")
    await openAppearance(page)
    await dark.scrollIntoViewIfNeeded()
    const box = await dark.boundingBox()
    if (box === null) throw new Error("Theme has no box")
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.locator("html")).toHaveAttribute(
      "data-color-scheme",
      "dark"
    )
    await expect
      .poll(async () => red(await statusBar(page)))
      .toBeLessThan(DARK_RED)
    // The next launch starts dark too: theme-color is what it reads first.
    const statusBarTag = page.locator('meta[name="theme-color"]')
    await expect(statusBarTag.first()).toHaveAttribute("content", "#1e1d1d")
    // The drawer and Settings were out of the top layer but still shown for
    // the one frame the strip showed, then back, focus where the tap left
    // it.
    await expect(page.locator('[data-slot="status-bar-nudge"]')).toHaveCount(0)
    const seen = await page.evaluate(() =>
      "nudgeSeen" in window && Array.isArray(window.nudgeSeen)
        ? window.nudgeSeen.map(String)
        : []
    )
    expect(seen.length).toBeGreaterThan(1)
    expect(new Set(seen)).toEqual(new Set(["lifted shown"]))
    expect(
      await page.evaluate(
        () =>
          "focusedAtTap" in window &&
          window.focusedAtTap === document.activeElement
      )
    ).toBe(true)
    await expect(drawer).toBeVisible()
    await expect(settings(page)).toBeVisible()
    await expect(drawer).toHaveCSS("visibility", "visible")

    // Back to light from the same sheet, then closing both: still no load.
    await lightTheme(page).click()
    await expect
      .poll(async () => red(await statusBar(page)))
      .toBeGreaterThan(DARK_RED)
    // Escape steps out of Appearance's page first.
    await page.keyboard.press("Escape")
    await expect(
      settings(page).getByRole("button", { name: "Back" })
    ).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(settings(page)).toBeHidden()
    await page.keyboard.press("Escape")
    await expect(drawer).toBeHidden()
    expect(await statusBar(page)).toBe(LIGHT)
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
      "half a thought"
    )
    await settled(page)
    expect(await unloads()).toBe(0)
    expect(loads).toHaveLength(0)
  })
})
