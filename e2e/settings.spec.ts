import type { Page } from "@playwright/test"

import {
  expect,
  hydrated,
  openDrawer,
  pickModel,
  replies,
  send,
  signInAsDev,
  tapInSheet,
  test,
  tokensOf,
  unique,
} from "./session"

// Settings (src/components/settings/settings-window.tsx): the account menu's Settings
// opens it at Account (the row itself has no gear); search
// filters its sections; Account shows who's signed in and signs out;
// Appearance flips the theme and wraps replies' long code lines;
// Customize's response style reaches the model (the mock names it) and is
// saved on the account; Usage counts each reply's tokens toward its
// model, all time. On a phone the sections come first, and a tap slides
// to one, with Back.

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Chats" })
const settings = (page: Page) => page.getByRole("dialog", { name: "Settings" })
const sections = (page: Page) =>
  settings(page).getByRole("tablist", { name: "Settings" })

/** Close floats over the dialog by hand-set offsets, so check it still sits on the page title's centre line. */
async function expectCenteredOnTitle(page: Page, heading = "Settings") {
  const title = await settings(page)
    .getByRole("heading", { name: heading, exact: true })
    .boundingBox()
  const close = await settings(page)
    .getByRole("button", { name: "Close" })
    .boundingBox()
  const middle = (box: typeof title) => (box?.y ?? 0) + (box?.height ?? 0) / 2
  expect(Math.abs(middle(title) - middle(close))).toBeLessThan(6)
}

/** Opens Settings from the account menu, as a person does. */
async function openSettings(page: Page) {
  await sidebar(page).getByRole("button", { name: "Dev", exact: true }).click()
  await page.getByRole("menuitem", { name: "Settings" }).click()
}

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("the account menu's Settings opens it at Account, with focus in search", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openSettings(page)
    await expect(settings(page)).toBeVisible()
    const search = settings(page).getByRole("searchbox", {
      name: "Search settings",
    })
    await expect(search).toBeFocused()
    // Filled like Library's search: a 36px field with a fill, no outline colour of its own.
    const field = search.locator("..")
    await expect(field).toHaveCSS("height", "36px")
    await expect(field).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(search).toHaveAttribute("placeholder", "Search…")
    await expect(
      sections(page).getByRole("tab", { name: "Account" })
    ).toHaveAttribute("aria-selected", "true")
    const account = settings(page).getByRole("tabpanel", { name: "Account" })
    await expect(account).toContainText("Dev")
    // Each test worker signs in as its own Dev (dev+N@chat.test).
    await expect(account).toContainText(/dev(\+\d+)?@chat\.test/)

    // Sign out ends the session and lands on sign-in.
    await settings(page).getByRole("button", { name: "Sign out" }).click()
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test("it shows its title and a Close button that returns focus to the account row", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openSettings(page)
    await expect(
      settings(page).getByRole("heading", { name: "Settings" })
    ).toBeVisible()
    await expectCenteredOnTitle(page, "Account")
    // Only the open section's name is the big title; "Settings" is a quiet label.
    const size = (name: string) =>
      settings(page)
        .getByRole("heading", { name, exact: true })
        .evaluate((node) => parseFloat(getComputedStyle(node).fontSize))
    expect(await size("Account")).toBeGreaterThan(18)
    expect(await size("Settings")).toBeLessThan(16)
    await settings(page).getByRole("button", { name: "Close" }).click()
    await expect(settings(page)).toBeHidden()
    await expect(
      sidebar(page).getByRole("button", { name: "Dev", exact: true })
    ).toBeFocused()
  })

  test("search keeps the sections that match, and says when none do", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openSettings(page)
    const search = settings(page).getByRole("searchbox", {
      name: "Search settings",
    })
    await search.fill("sign")
    await expect(sections(page).getByRole("tab")).toHaveText(["Account"])
    await search.fill("wrap")
    await expect(sections(page).getByRole("tab")).toHaveText(["Appearance"])

    await search.fill("tokens")
    await expect(sections(page).getByRole("tab")).toHaveText(["Usage"])

    await search.fill("zanzibarite")
    await expect(sections(page).getByRole("tab")).toHaveCount(0)
    await expect(settings(page)).toContainText("No settings found")

    await settings(page).getByRole("button", { name: "Clear search" }).click()
    await expect(search).toHaveValue("")
    await expect(search).toBeFocused()
    await expect(sections(page).getByRole("tab")).toHaveText([
      "Account",
      "Appearance",
      "Customize",
      "Usage",
    ])
  })

  test("Appearance flips the theme and wraps long code lines", async ({
    page,
  }) => {
    await signInAsDev(page)
    await send(page, "Show me some markdown")
    const code = page.locator('[data-streamdown="code-block-body"] pre').first()
    await expect(code).toHaveCSS("white-space", "pre")

    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Appearance" }).click()
    const html = page.locator("html")
    const scheme = await html.getAttribute("data-color-scheme")
    await settings(page).getByRole("button", { name: "Dark theme" }).click()
    await expect(html).not.toHaveAttribute("data-color-scheme", scheme ?? "")

    const wrap = settings(page).getByRole("switch", {
      name: "Wrap long code blocks",
    })
    await expect(wrap).not.toBeChecked()
    // Its name works it too: the row is a Field.
    await settings(page).getByText("Wrap long code blocks").click()
    await expect(wrap).toBeChecked()
    await expect(html).toHaveAttribute("data-code-wrap", "wrap")
    await expect(code).toHaveCSS("white-space", "pre-wrap")

    await page.reload()
    await expect(html).toHaveAttribute("data-code-wrap", "wrap")
  })

  test("Appearance's accent color applies at once and stays saved", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Appearance" }).click()
    const send = () =>
      page.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--send")
          .trim()
      )
    expect(await send()).toBe("#ec4899")
    const presets = settings(page).getByRole("listbox", { name: "Presets" })
    await expect(presets.getByRole("option", { name: "Pink" })).toHaveAttribute(
      "aria-selected",
      "true"
    )

    await presets.getByRole("option", { name: "Blue" }).click()
    await expect.poll(send).toBe("#2f7bf5")
    await page.reload()
    // On <html> from the head's script, before anything hydrates.
    await expect(page.locator("html")).toHaveAttribute(
      "style",
      /--accent-light: #2f7bf5/
    )
    expect(await send()).toBe("#2f7bf5")

    // A pale custom color deepens until the send button's white ink reads.
    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Appearance" }).click()
    await settings(page).getByRole("button", { name: "Custom color" }).click()
    const hex = page.getByRole("textbox", { name: "Hex" })
    await hex.fill("#fde68a")
    await hex.press("Enter")
    await expect.poll(send).not.toBe("#2f7bf5")
    expect(await send()).not.toBe("#fde68a")
    expect(await send()).toMatch(/^#[0-9a-f]{6}$/)

    // Pink again clears the choice.
    await page.keyboard.press("Escape")
    await presets.getByRole("option", { name: "Pink" }).click()
    await expect.poll(send).toBe("#ec4899")
    expect(await page.evaluate(() => localStorage.getItem("accent"))).toBeNull()
  })

  // ui-sdk's agent test: an agent finds the accent color by its name and
  // can set it, and it's saved as a person's pick is.
  test("an agent can set the accent color", async ({ page }) => {
    await signInAsDev(page)
    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Appearance" }).click()
    const refOf = () =>
      page.evaluate(
        () =>
          window.agent.snapshot().find((part) => part.label === "Accent color")
            ?.ref ?? ""
      )
    await expect.poll(refOf).not.toBe("")
    const set = await page.evaluate(
      async (ref) => {
        const result = await window.agent.act({
          steps: [{ ref, action: "setValue", args: ["#2f7bf5"] }],
        })
        return result.ok ? "set" : (result.error?.message ?? "refused")
      },
      await refOf()
    )
    expect(set).toBe("set")
    await expect(
      settings(page).getByRole("option", { name: "Blue" })
    ).toHaveAttribute("aria-selected", "true")
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("accent")))
      .toContain("#2f7bf5")
  })

  // ui-sdk's agent test: an agent finds the switch by its name and can
  // turn it on.
  test("an agent can turn on Wrap long code blocks", async ({ page }) => {
    await signInAsDev(page)
    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Appearance" }).click()
    const wrap = settings(page).getByRole("switch", {
      name: "Wrap long code blocks",
    })
    await expect(wrap).not.toBeChecked()
    // The agent learns of the switch a beat after it shows, as its part
    // registers, so wait for it there as an agent would.
    const refOf = () =>
      page.evaluate(
        () =>
          window.agent
            .snapshot()
            .find((part) => part.label === "Wrap long code blocks")?.ref ?? ""
      )
    await expect.poll(refOf).not.toBe("")
    const turned = await page.evaluate(
      async (ref) => {
        const result = await window.agent.act({
          steps: [{ ref, action: "setChecked", args: [true] }],
        })
        return result.ok ? "on" : (result.error?.message ?? "refused")
      },
      await refOf()
    )
    expect(turned).toBe("on")
    await expect(wrap).toBeChecked()
  })

  test("Customize's response style reaches the model and stays saved", async ({
    page,
  }) => {
    await signInAsDev(page)
    const openCustomize = async () => {
      await openSettings(page)
      await sections(page).getByRole("tab", { name: "Customize" }).click()
    }
    await openCustomize()
    const style = settings(page).getByRole("combobox", {
      name: /^Response style/,
    })
    await expect(style).toHaveText("Default")
    await style.click()
    const saved = page.waitForResponse(/update-user/)
    await page.getByRole("option", { name: "Concise" }).click()
    expect((await saved).ok()).toBe(true)
    await page.keyboard.press("Escape")

    await send(page, unique("Say hi (style)"))
    await expect(replies(page).last()).toContainText("Styled as concise.")

    // Custom: its words, saved as typing rests.
    await page.reload()
    await hydrated(page)
    await openCustomize()
    await expect(style).toHaveText("Concise")
    await style.click()
    await page.getByRole("option", { name: "Custom" }).click()
    const instructions = settings(page).getByRole("textbox", {
      name: "Custom instructions",
    })
    const typed = page.waitForResponse(/update-user/)
    await instructions.fill("Answer like a pirate.")
    expect((await typed).ok()).toBe(true)
    await page.keyboard.press("Escape")
    await page.goto("/")
    // Before hydration, Enter is only a new line.
    await hydrated(page)
    await send(page, unique("Say hi (style)"))
    await expect(replies(page).last()).toContainText(
      'Styled as custom, "Answer like a pirate.".'
    )

    // Back to Default, which hides the box.
    await openCustomize()
    await style.click()
    await page.getByRole("option", { name: "Default" }).click()
    await expect(settings(page).getByRole("textbox")).toHaveCount(0)
  })

  // ui-sdk's agent test: an agent finds the response style by its name
  // and can choose one, which saves like a pick does.
  test("an agent can choose a response style", async ({ page }) => {
    await signInAsDev(page)
    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Customize" }).click()
    const style = settings(page).getByRole("combobox", {
      name: /^Response style/,
    })
    await expect(style).toHaveText("Default")
    // As with the switch, the agent sees the select a beat after it shows.
    const refOf = () =>
      page.evaluate(
        () =>
          window.agent
            .snapshot()
            .find((part) => part.label?.startsWith("Response style") === true)
            ?.ref ?? ""
      )
    await expect.poll(refOf).not.toBe("")
    const choose = async (value: string) => {
      const saved = page.waitForResponse(/update-user/)
      const ref = await refOf()
      const chosen = await page.evaluate(
        async ([ref, value]) => {
          const result = await window.agent.act({
            steps: [{ ref, action: "setValue", args: [value] }],
          })
          return result.ok ? value : (result.error?.message ?? "refused")
        },
        [ref, value] as const
      )
      expect(chosen).toBe(value)
      expect((await saved).ok()).toBe(true)
    }
    await choose("formal")
    await expect(style).toHaveText("Formal")
    // Back to Default, which the other tests start from.
    await choose("default")
    await expect(style).toHaveText("Default")
  })

  test("Usage counts a reply's tokens toward its model", async ({ page }) => {
    await signInAsDev(page)
    const before = await tokensOf(page, "Nano Omni")

    await pickModel(page, "Nano Omni")
    await send(page, unique("Count my tokens"))
    await expect(replies(page).last()).toContainText("Done.")

    await expect(async () => {
      expect(await tokensOf(page, "Nano Omni")).toBeGreaterThan(before)
    }).toPass()
    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Usage" }).click()
    await expect(
      settings(page).getByRole("img", {
        name: /^Tokens by model: .*Nano Omni \d+%/,
      })
    ).toBeVisible()
  })

  test("Usage's bar and legend dots keep an edge in forced colors", async ({
    page,
  }) => {
    await signInAsDev(page)
    await send(page, unique("Give me a bar"))
    await expect(replies(page).last()).toContainText("Done.")
    await page.emulateMedia({ forcedColors: "active" })
    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Usage" }).click()
    const usage = settings(page).getByRole("tabpanel", { name: "Usage" })
    // Forced colors strips every fill, so a block with no border is gone.
    const block = usage.locator('[data-slot="usage-bar"] [data-part]').first()
    await expect(block).toBeVisible()
    await expect(block).not.toHaveCSS("border-top-width", "0px")
    const dot = usage
      .locator('[data-slot="usage-legend-item"] > span[aria-hidden]')
      .first()
    await expect(dot).not.toHaveCSS("border-top-width", "0px")
  })

  /** Opens Settings at Customize and returns its two controls. */
  async function openCustomize(page: Page) {
    await openSettings(page)
    await sections(page).getByRole("tab", { name: "Customize" }).click()
    return {
      style: settings(page).getByRole("combobox", { name: /^Response style/ }),
      words: settings(page).getByRole("textbox", {
        name: "Custom instructions",
      }),
    }
  }

  /** Puts the account back on Default with no words, where tests start. */
  async function resetCustomize(page: Page) {
    const status = await page.evaluate(async () => {
      const response = await fetch("/api/auth/update-user", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          responseStyle: "default",
          customInstructions: "",
        }),
      })
      return response.status
    })
    expect(status).toBe(200)
  }

  test("the last words typed save as Settings closes", async ({ page }) => {
    await signInAsDev(page)
    const { style, words } = await openCustomize(page)
    await style.click()
    await page.getByRole("option", { name: "Custom" }).click()
    const saved = page.waitForRequest(
      (request) =>
        request.url().includes("update-user") &&
        request.postData()?.includes("Reply in haiku.") === true
    )
    await words.fill("Reply in haiku.")
    // At once, before typing has rested.
    await page.keyboard.press("Escape")
    await expect(settings(page)).toBeHidden()
    await (await saved).response()

    await page.reload()
    await hydrated(page)
    const reopened = await openCustomize(page)
    await expect(reopened.words).toHaveValue("Reply in haiku.")
    await resetCustomize(page)
  })

  test("another browser's change shows when Settings opens", async ({
    page,
    browser,
  }) => {
    await signInAsDev(page)
    // A second browser, signed in before the change: its session cookie
    // still holds Default.
    const other = await browser.newContext()
    const there = await other.newPage()
    await signInAsDev(there)

    const { style } = await openCustomize(page)
    await style.click()
    const saved = page.waitForResponse(/update-user/)
    await page.getByRole("option", { name: "Formal" }).click()
    expect((await saved).ok()).toBe(true)

    const seen = await openCustomize(there)
    await expect(seen.style).toHaveText("Formal")
    await other.close()
    await resetCustomize(page)
  })

  test.describe(() => {
    // The failed request is logged by the browser.
    test.use({ allowedProblems: [/Failed to load resource/] })

    test("a save that fails says so and shows what's saved", async ({
      page,
    }) => {
      await signInAsDev(page)
      const { style } = await openCustomize(page)
      await expect(style).toHaveText("Default")
      await page.route(/update-user/, (route) => route.abort())
      await style.click()
      await page.getByRole("option", { name: "Concise" }).click()
      await expect(
        page.getByText("Couldn't save your response style")
      ).toBeVisible()
      await expect(style).toHaveText("Default")
    })
  })

  test.describe(() => {
    // The refusal is a 400, which the browser logs.
    test.use({ allowedProblems: [/status of 400/] })

    // The rules themselves (every length and style) are Vitest properties
    // in src/lib/auth/customize-rules.test.ts; this proves the server
    // attaches them to both fields.
    test("the server refuses a style it doesn't know and Custom words over the limit", async ({
      page,
    }) => {
      await signInAsDev(page)
      const statuses = await page.evaluate(async () => {
        const post = async (body: object) =>
          (
            await fetch("/api/auth/update-user", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(body),
            })
          ).status
        return [
          await post({ responseStyle: "pirate" }),
          await post({ customInstructions: "x".repeat(1_501) }),
        ]
      })
      expect(statuses).toEqual([400, 400])
    })
  })

  test("the account row has no gear", async ({ page }) => {
    await signInAsDev(page)
    await expect(
      sidebar(page).getByRole("button", { name: "Dev", exact: true })
    ).toBeVisible()
    await expect(
      sidebar(page).getByRole("button", { name: "Settings" })
    ).toHaveCount(0)
  })
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("the sections come first, then a tap slides to one and Back returns", async ({
    page,
  }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
    const menu = page.getByRole("menu")
    await tapInSheet(menu, menu.getByRole("menuitem", { name: "Settings" }))

    const sheet = settings(page)
    await expect(sheet).toBeVisible()
    const account = sections(page).getByRole("tab", { name: "Account" })
    await expect(account).toBeVisible()
    await expect(sheet.getByRole("button", { name: "Sign out" })).toBeHidden()

    await tapInSheet(sheet, account)
    await expect(sheet.getByRole("button", { name: "Sign out" })).toBeVisible()
    await expect(account).toBeHidden()

    await sheet.getByRole("button", { name: "Back to settings" }).tap()
    await expect(account).toBeVisible()
  })

  test("it shows its title and a Close button on both of its screens", async ({
    page,
  }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
    const menu = page.getByRole("menu")
    await tapInSheet(menu, menu.getByRole("menuitem", { name: "Settings" }))

    const sheet = settings(page)
    await expect(sheet.getByRole("heading", { name: "Settings" })).toBeVisible()
    const close = sheet.getByRole("button", { name: "Close" })
    await expect(close).toBeVisible()
    await expectCenteredOnTitle(page)
    await tapInSheet(
      sheet,
      sections(page).getByRole("tab", { name: "Account" })
    )
    await expect(close).toBeVisible()
    await expectCenteredOnTitle(page, "Account")
    await close.tap()
    await expect(sheet).toBeHidden()
    await expect(
      drawer.getByRole("button", { name: "Dev", exact: true })
    ).toBeFocused()
  })
})
