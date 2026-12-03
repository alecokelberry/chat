import { readFileSync } from "node:fs"

import type { Page } from "@playwright/test"

import {
  closeDeleteToast,
  expect,
  pick,
  replies,
  send,
  settled,
  signInAsDev,
  test,
  unique,
} from "./session"

// The agent-ready gate (ui-sdk skill, references/agent-ready.md): on each key screen and state, every control the bridge lists
// (window.agent.snapshot(), dev and test builds) has a name, and the controls that act for the person (Delete, Send, Retry, Sign out)
// carry `confirm`, so an agent has to ask first. A failure names the component and ref of what lost its name.
// A new screen or menu joins the list below when it lands (DESIGN.md › Access).

const pairs = [
  { colorScheme: "light", name: "390", viewport: { width: 390, height: 844 } },
  { colorScheme: "dark", name: "1440", viewport: { width: 1440, height: 900 } },
] as const

/** What the page lists for an agent, less what is off the page and the bridge's own notes ("N more" past 100, "closed" for tabs it opens itself). */
const onPage = (page: Page) =>
  page.evaluate(() =>
    window.agent
      .snapshot()
      .filter(
        (entry) =>
          entry.offPage !== true &&
          entry.component !== "more" &&
          entry.component !== "closed"
      )
  )

/** Fails on any listed control without a name, naming it. Each of `confirmed` must be listed (an entry's label, or a button of one, like a menu's items) and carry data-agent-confirm. */
async function expectAgentReady(
  page: Page,
  screen: string,
  confirmed: string[] = []
) {
  await settled(page)
  const entries = await onPage(page)
  const unnamed = entries
    .filter((entry) => (entry.label ?? "") === "")
    .map((entry) => `${entry.component} ${entry.ref}`)
  expect(unnamed, `${screen}: controls an agent can't name`).toEqual([])
  for (const label of confirmed) {
    const listed = entries.some(
      (entry) => entry.label === label || (entry.buttons ?? []).includes(label)
    )
    expect(listed, `${screen}: ${label} isn't listed`).toBe(true)
    await expect(
      page
        .getByRole("button", { name: label, exact: true })
        .or(page.getByRole("menuitem", { name: label, exact: true }))
        .first(),
      `${screen}: ${label} needs a person's confirm`
    ).toHaveAttribute("data-agent-confirm", /\S/)
  }
}

for (const { colorScheme, name, viewport } of pairs) {
  const phone = viewport.width < 600

  test.describe(`${colorScheme} at ${name}`, () => {
    test.use({ viewport, colorScheme })

    // A phone keeps the list in a drawer.
    async function list(page: Page) {
      if (!phone) return page.getByRole("navigation", { name: "Chats" })
      await page.getByRole("button", { name: "Open sidebar" }).click()
      const drawer = page.getByRole("dialog", { name: "Chats" })
      await expect(drawer).toBeVisible()
      return drawer
    }

    /** Deletes the chat at `path` for good, so the account's list stays short (the bridge lists only the first 100 controls). */
    async function deleteForGood(page: Page, path: string) {
      await page.goto("/")
      const row = (await list(page))
        .getByRole("listitem")
        .filter({ has: page.locator(`a[href="${path}"]`) })
      await row.hover()
      await row.getByRole("button", { name: /^Actions for / }).click()
      await page.getByRole("menuitem", { name: "Delete" }).click()
      await closeDeleteToast(page)
    }

    test("a new chat, a saved chat and its menu", async ({ page }) => {
      await signInAsDev(page)
      await expectAgentReady(page, "new chat", ["Send"])

      await send(page, unique("Agent ready"))
      await expect(replies(page)).toHaveText([/Done\.$/])
      const path = new URL(page.url()).pathname
      await expectAgentReady(page, "saved chat", ["Send", "Retry"])

      const drawer = await list(page)
      await expectAgentReady(page, "chat list")
      const row = drawer
        .getByRole("listitem")
        .filter({ has: page.locator("a[aria-current=page]") })
      await row.hover()
      await row.getByRole("button", { name: /^Actions for / }).click()
      await expect(page.getByRole("menu")).toBeVisible()
      await expectAgentReady(page, "chat menu", ["Delete"])
      await deleteForGood(page, path)
    })

    test("the account menu", async ({ page }) => {
      await signInAsDev(page)
      const drawer = await list(page)
      await drawer.getByRole("button", { name: "Dev", exact: true }).click()
      await expect(page.getByRole("menu")).toBeVisible()
      await expectAgentReady(page, "account menu", ["Sign out"])
    })

    test("Search", async ({ page }) => {
      await signInAsDev(page)
      await page.keyboard.press("ControlOrMeta+k")
      const field = page.getByRole("combobox", { name: "Search chats" })
      await expect(field).toBeVisible()
      await expectAgentReady(page, "search")
      await field.fill("seeded")
      await expect(page.getByRole("option").first()).toBeVisible()
      await expectAgentReady(page, "search results")
    })

    test("each Settings tab", async ({ page }) => {
      await signInAsDev(page)
      const drawer = await list(page)
      await drawer.getByRole("button", { name: "Dev", exact: true }).click()
      await page.getByRole("menuitem", { name: "Settings" }).click()
      const settings = page.getByRole("dialog", { name: "Settings" })
      await expect(settings).toBeVisible()
      for (const tab of ["Account", "Appearance", "Customize", "Usage"]) {
        // On a phone the sections come first and a tap slides to one.
        const back = settings.getByRole("button", { name: "Back to settings" })
        if (phone && (await back.isVisible())) {
          await back.click()
          await expect(back).toBeHidden()
        }
        await settings.getByRole("tab", { name: tab }).click()
        await expect(
          settings.getByRole("tabpanel", { name: tab })
        ).toBeVisible()
        await expectAgentReady(
          page,
          `settings ${tab}`,
          tab === "Account" ? ["Sign Out"] : []
        )
      }
    })

    test("the Library and its viewer", async ({ page }) => {
      await signInAsDev(page)
      await pick(page, [
        {
          name: "agent.jpg",
          mimeType: "image/jpeg",
          buffer: readFileSync("e2e/fixtures/small.jpg"),
        },
      ])
      await expect(
        page.getByRole("list", { name: "Attached files" }).locator("img")
      ).toHaveCount(1)
      await send(page, unique("A photo"))
      await expect(replies(page)).toHaveText([/Done\.$/])
      const path = new URL(page.url()).pathname

      const drawer = await list(page)
      await drawer.getByRole("link", { name: "Library" }).click()
      await expect(page).toHaveURL(/\/library$/)
      await expect(
        page.getByRole("main").getByRole("listitem").first()
      ).toBeVisible()
      await expectAgentReady(page, "library")

      await page
        .getByRole("main")
        .getByRole("listitem")
        .filter({ hasText: "agent.jpg" })
        .getByRole("button")
        .first()
        .click()
      await expect(page.getByRole("dialog")).toBeVisible()
      await expectAgentReady(page, "library viewer")
      await deleteForGood(page, path)
    })

    test("the Budget and its Add form", async ({ page }) => {
      await signInAsDev(page)
      const drawer = await list(page)
      await drawer.getByRole("link", { name: "Budget" }).click()
      await expect(page).toHaveURL(/\/budget\?month=/)
      const main = page.getByRole("main")
      await expect(main.getByRole("heading", { name: "Budget" })).toBeVisible()
      await expectAgentReady(page, "budget")
      await main
        .getByRole("button", { name: "Add", exact: true })
        .first()
        .click()
      await expect(
        page.getByRole("dialog", { name: "Add transaction" })
      ).toBeVisible()
      await expectAgentReady(page, "budget add form")
    })

    test("a toast's Undo: an agent presses it and the chat comes back", async ({
      page,
    }) => {
      await signInAsDev(page)
      const text = unique("Undo me")
      await send(page, text)
      await expect(replies(page)).toHaveText([/Done\.$/])
      const path = new URL(page.url()).pathname

      const drawer = await list(page)
      const row = drawer.getByRole("listitem").filter({
        has: page.locator(`a[href="${path}"]`),
      })
      await row.hover()
      await row.getByRole("button", { name: /^Actions for / }).click()
      await page.getByRole("menuitem", { name: "Delete" }).click()
      const toast = page
        .getByRole("region", { name: "Notifications" })
        .locator("[data-slot=toast]:not([data-ending-style])")
      await expect(toast).toContainText("Chat deleted")
      await expectAgentReady(page, "toast with Undo")

      const result = await page.evaluate(() =>
        window.agent.act({
          steps: [{ ref: "Chat deleted", action: "press", args: ["Undo"] }],
        })
      )
      expect(result.ok, result.error?.message).toBe(true)
      await expect(toast).toHaveCount(0)
      await page.reload()
      const back = await list(page)
      await expect(back.locator(`a[href="${path}"]`)).toBeVisible()
      await deleteForGood(page, path)
    })
  })
}
