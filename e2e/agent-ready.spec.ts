import { readFileSync } from "node:fs"

import type { Page } from "@playwright/test"

import {
  closeDeleteToast,
  expect,
  openFiles,
  pick,
  replies,
  send,
  settled,
  signInAsDev,
  test,
  unique,
  viewerOf,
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
      // A computer's composer holds "Private chat"; a phone's header holds "Private".
      await expect(page.getByRole("button", { name: "Private" })).toBeVisible()

      await send(page, unique("Agent ready"))
      await expect(replies(page)).toHaveText([/Done\.$/])
      const path = new URL(page.url()).pathname
      await expectAgentReady(page, "saved chat", ["Send", "Retry"])
      await page.getByRole("button", { name: "Chat actions" }).click()
      await expect(page.getByRole("menu")).toBeVisible()
      await expectAgentReady(page, "title menu", ["Delete"])
      await page.keyboard.press("Escape")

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

    test("the drawer's New Chat menu", async ({ page }) => {
      test.skip(!phone, "only the phone drawer has this menu")
      await signInAsDev(page)
      const drawer = await list(page)
      await drawer
        .getByRole("button", { name: "New Chat", exact: true })
        .click()
      await expect(page.getByRole("menu")).toBeVisible()
      await expectAgentReady(page, "new chat menu")
      const entries = await onPage(page)
      expect(
        entries.some((entry) =>
          (entry.buttons ?? []).includes("Private chat")
        ) || entries.some((entry) => entry.label === "Private chat")
      ).toBe(true)
    })

    test("the drawer's selection mode and its menu", async ({ page }) => {
      test.skip(!phone, "only the phone drawer selects chats")
      await signInAsDev(page)
      const drawer = await list(page)
      const row = drawer
        .getByRole("listitem")
        .filter({ has: page.getByRole("link", { name: "Seeded pinned" }) })
      await row.hover()
      await row.getByRole("button", { name: /^Actions for / }).click()
      await page.getByRole("menuitem", { name: "Select" }).click()
      await expect(drawer.getByRole("status")).toHaveText("1 selected")
      await expectAgentReady(page, "selection mode", ["Delete"])
      await drawer.getByRole("button", { name: "Selection options" }).click()
      await expect(page.getByRole("menu")).toBeVisible()
      await expectAgentReady(page, "selection menu")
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

    test("each Settings group", async ({ page }) => {
      await signInAsDev(page)
      const drawer = await list(page)
      await drawer.getByRole("button", { name: "Dev", exact: true }).click()
      const settings = page.getByRole("dialog", { name: "Settings" })
      await expect(settings).toBeVisible()
      await expect(
        settings.getByRole("button", { name: "Sign out" })
      ).toBeVisible()
      for (const tab of ["Appearance", "Chats", "Usage"]) {
        const row = settings.getByRole("button", {
          name: new RegExp(`^${tab}`),
        })
        // On a phone a group is its own page, opened from the list.
        if ((await row.count()) > 0) await row.click()
        const region = settings.getByRole("region", { name: tab })
        await region.locator("h2").scrollIntoViewIfNeeded()
        await expect(region).toBeVisible()
        await expectAgentReady(page, `settings ${tab}`)
        const entries = await onPage(page)
        expect(
          entries.some((entry) =>
            ["Close", "Back"].some(
              (name) =>
                entry.label === name || (entry.buttons ?? []).includes(name)
            )
          ),
          `settings ${tab}: Close isn't listed`
        ).toBe(true)
        const back = settings.getByRole("button", { name: "Back" })
        if ((await back.count()) > 0) {
          await back.click()
          await expect(back).toHaveCount(0)
          await expect(
            settings.getByRole("button", { name: "Sign out" })
          ).toBeVisible()
        }
      }
    })

    test("Files and the image viewer", async ({ page }) => {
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

      const search = await openFiles(page)
      await expect(search.getByRole("listitem").first()).toBeVisible()
      await expectAgentReady(page, "files")
      if (phone) {
        // The tab bar is listed with the new-chat screen; Files' phone Filter menu is the new one.
        await search.getByRole("button", { name: "Filter" }).click()
        await expect(
          page.getByRole("menuitemradio", { name: "Images" })
        ).toBeVisible()
        await expectAgentReady(page, "files filter menu")
        await page.keyboard.press("Escape")
        await expect(
          page.getByRole("menuitemradio", { name: "Images" })
        ).toHaveCount(0)
      }

      await search
        .getByRole("listitem")
        .filter({ hasText: "agent.jpg" })
        .getByRole("button")
        .first()
        .click()
      await expect(viewerOf(page)).toBeVisible()
      await expectAgentReady(page, "files viewer")
      await page.keyboard.press("Escape")
      // A phone's Files is a screen: its Chat tab leaves it, and Escape is for a computer's dialog.
      if (phone) await page.getByRole("tab", { name: "Chat" }).click()
      else await page.keyboard.press("Escape")
      await expect(search).toBeHidden()
      await deleteForGood(page, path)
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
