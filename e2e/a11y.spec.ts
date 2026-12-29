import AxeBuilder from "@axe-core/playwright"
import type { Page } from "@playwright/test"

import {
  expect,
  greeting,
  openDrawer,
  pick,
  pickModel,
  send,
  settled,
  signInAsDev,
  test,
} from "./session"

// An accessibility scan (axe-core) of the main screens, at 390 in light and
// 1440 in dark: sign-in, a new chat, a chat with a markdown reply, the
// model picker, a reply's app action step, the chat list's drawer (at 390) and its selection mode, a row's menu,
// attachments (tiles, a question's images and the
// viewer), Search open with a query (its preview beside, at 1440) and a
// result's menu, and Settings open at Account and scrolled to Usage. It fails on serious or
// critical WCAG 2.2 AA problems, and says which rule and which elements.
// Contrast depends on the scheme and structure on the width, so these two
// pairs (the ones the screenshots use) cover both. The accepted risk: a
// fault that only shows in dark at 390 or in light at 1440.
// A new screen joins the list in `screens` when it lands (DESIGN.md ›
// Access).

const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

async function scan(page: Page) {
  // A menu still fading in fails contrast; scan it once it's shown.
  await settled(page)
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
  const failures = violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help}\n` +
        v.nodes.map((n) => `  ${n.target.join(" ")}`).join("\n")
    )
  expect(failures, "accessibility problems").toEqual([])
}

const pairs = [
  { colorScheme: "light", name: "390", viewport: { width: 390, height: 844 } },
  { colorScheme: "dark", name: "1440", viewport: { width: 1440, height: 900 } },
] as const

for (const { colorScheme, name, viewport } of pairs) {
  test.describe(`${colorScheme} at ${name}`, () => {
    test.use({ viewport, colorScheme })

    test("sign-in", async ({ page }) => {
      await page.goto("/sign-in")
      await expect(
        page.getByRole("button", { name: "Sign in as Dev" })
      ).toBeVisible()
      await scan(page)
    })

    test("a new chat, a markdown reply, and the chat's menus", async ({
      page,
    }) => {
      await signInAsDev(page)
      await expect(greeting(page)).toBeVisible()
      await scan(page)

      await send(page, "Show me some markdown")
      await expect(page.getByRole("article", { name: "Reply" })).toContainText(
        "Done.",
        { timeout: 15_000 }
      )
      await scan(page)

      await page.getByRole("combobox", { name: "Model" }).click()
      await expect(page.getByRole("listbox")).toBeVisible()
      await scan(page)
      await page.keyboard.press("Escape")
      await expect(page.getByRole("listbox")).toBeHidden()

      // A phone hides the column: its drawer holds the list.
      let list = page.getByRole("navigation", { name: "Chats" })
      if (viewport.width < 600) {
        await page.getByRole("button", { name: "Open sidebar" }).click()
        list = page.getByRole("dialog", { name: "Chats" })
        await expect(list).toBeVisible()
        await scan(page)
      }
      const row = list
        .getByRole("listitem")
        .filter({ has: page.locator("a[aria-current=page]") })
      await row.hover()
      await row.getByRole("button", { name: /^Actions for / }).click()
      await expect(page.getByRole("menu")).toBeVisible()
      await scan(page)
      await page.keyboard.press("Escape")
      await expect(page.getByRole("menu")).toBeHidden()
    })

    test("the drawer selecting chats", async ({ page }) => {
      test.skip(viewport.width >= 600, "selection is the phone drawer's")
      await signInAsDev(page)
      const drawer = await openDrawer(page, { touch: false })
      const row = drawer
        .getByRole("listitem")
        .filter({ has: page.getByRole("link", { name: "Seeded pinned" }) })
      await row
        .getByRole("button", { name: /^Actions for / })
        .click({ force: true })
      await page.getByRole("menuitem", { name: "Select" }).click()
      await expect(drawer.getByRole("status")).toHaveText("1 selected")
      await scan(page)
    })

    test("a reply's app action step", async ({ page }) => {
      await signInAsDev(page)
      await send(page, "Please switch to dark mode")
      const step = page.getByRole("button", { name: /^Theme: / })
      await expect(step).toBeVisible()
      await scan(page)
      await step.click()
      await expect(step).toHaveAttribute("aria-expanded", "true")
      await scan(page)
    })

    test("attachments: tiles, a question's images and the viewer", async ({
      page,
    }) => {
      await signInAsDev(page)
      await pick(page, ["e2e/fixtures/small.jpg", "e2e/fixtures/notes.pdf"])
      const attached = page.getByRole("list", { name: "Attached files" })
      await expect(attached.locator("img")).toHaveCount(1)
      // A document's chip, here and later in the question.
      await expect(attached.locator("[data-slot=attachment]")).toHaveCount(1)
      await scan(page)

      // The line under the composer when the model can't see images.
      await pickModel(page, "Ultra")
      await expect(
        page.getByRole("status").filter({ hasText: "Ultra can't see images" })
      ).toHaveCount(1)
      await scan(page)
      await page.getByRole("button", { name: "Switch to Super" }).click()

      await send(page, "What's this?")
      await expect(page.getByRole("article", { name: "Reply" })).toContainText(
        "Done.",
        { timeout: 15_000 }
      )
      await scan(page)

      await page.getByRole("button", { name: "View small.jpg" }).click()
      await expect(page.getByRole("dialog")).toBeVisible()
      await scan(page)
    })

    test("Search", async ({ page }) => {
      await signInAsDev(page)
      await page.keyboard.press("ControlOrMeta+k")
      const field = page.getByRole("combobox", { name: "Search chats" })
      await field.fill("seeded")
      await expect(page.getByRole("option").first()).toBeVisible()
      // The field names the list it controls (beta.24 left it off; beta.26 sets it).
      const listId = await field.getAttribute("aria-controls")
      expect(listId).toBeTruthy()
      await expect(
        page.locator(`[id="${listId}"][role="listbox"]`)
      ).toBeVisible()
      await scan(page)
      // A result's … open.
      const row = page.locator('[data-slot="command-row"]').first()
      await row.hover()
      await row.locator("button").click()
      // Settled, not mid-fade, so contrast is measured at full ink.
      await expect(page.getByRole("menu")).toHaveCSS("opacity", "1")
      await scan(page)
    })

    test("Settings", async ({ page }) => {
      await signInAsDev(page)
      if (name === "390")
        await page.getByRole("button", { name: "Open sidebar" }).click()
      await page.getByRole("button", { name: "Dev", exact: true }).click()
      const settings = page.getByRole("dialog", { name: "Settings" })
      await expect(settings).toBeVisible()
      await scan(page)
      await expect(
        settings.getByRole("button", { name: "Sign out" })
      ).toBeVisible()
      await scan(page)
      // On a phone each group is its own page, scanned in turn; Usage's bar and legend, once loaded.
      if (name === "390") {
        for (const group of ["Appearance", "Chats"]) {
          await settings
            .getByRole("button", { name: new RegExp(`^${group}`) })
            .click()
          await expect(
            settings.getByRole("region", { name: group })
          ).toBeInViewport()
          await scan(page)
          await settings.getByRole("button", { name: "Back" }).click()
          await expect(
            settings.getByRole("button", { name: "Back" })
          ).toHaveCount(0)
        }
        await settings.getByRole("button", { name: /^Usage/ }).click()
      }
      await settings
        .getByRole("region", { name: "Usage" })
        .locator("h2")
        .scrollIntoViewIfNeeded()
      await expect(
        settings.locator('[data-slot="usage-bar"]:visible')
      ).toBeVisible()
      await expect(settings.locator('[aria-busy="false"]')).toBeVisible()
      await scan(page)
    })
  })
}
