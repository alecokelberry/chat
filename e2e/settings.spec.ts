import type { Locator, Page } from "@playwright/test"

import {
  expect,
  hydrated,
  overlaysGone,
  openDrawer,
  pickModel,
  replies,
  send,
  signInAsDev,
  test,
  tokensOf,
  unique,
} from "./session"

// Settings (src/components/settings/settings-window.tsx): the account row
// opens it. On a computer it is one page: who's signed in, then Appearance,
// Chats and Usage groups, and Sign out once at the bottom; on a phone a list
// whose rows open a page for each group;
// Appearance picks the theme and wraps replies' long code lines;
// Chats' Sort by orders the chat list and its response style reaches the model (the mock names it) and is
// saved on the account; Usage counts each reply's tokens toward its
// model, all time. It's a dialog on a computer and a sheet on a phone.

const sidebar = (page: Page) => page.getByRole("navigation", { name: "Chats" })
const settings = (page: Page) => page.getByRole("dialog", { name: "Settings" })
const group = (page: Page, name: string) =>
  settings(page).getByRole("region", { name })
const groups = (page: Page) => settings(page).locator("section > h2")
const heading = (page: Page, name: string) =>
  group(page, name).getByRole("heading", { name, exact: true })

/** Close floats over the dialog by hand-set offsets, so check it still sits on the page title's centre line. Polled: the sheet may still be sliding in. */
async function expectCenteredOnTitle(page: Page) {
  const middle = async (name: string, exact: boolean) => {
    const box = await settings(page)
      .getByRole(name === "Close" ? "button" : "heading", { name, exact })
      .boundingBox()
    return (box?.y ?? 0) + (box?.height ?? 0) / 2
  }
  await expect
    .poll(async () =>
      Math.abs(
        (await middle("Settings", true)) - (await middle("Close", false))
      )
    )
    .toBeLessThan(6)
}

/** A phone's page titles sit on the screen's centre line (polled: the page may still be sliding in). */
async function expectCenteredInSheet(page: Page, title: Locator) {
  const middle = async (locator: Locator) => {
    const box = await locator.boundingBox()
    return (box?.x ?? 0) + (box?.width ?? 0) / 2
  }
  await expect
    .poll(async () =>
      Math.abs((await middle(title)) - (page.viewportSize()?.width ?? 0) / 2)
    )
    .toBeLessThan(2)
}

/** Opens Settings from the account row, as a person does. */
async function openSettings(page: Page) {
  await sidebar(page).getByRole("button", { name: "Dev", exact: true }).click()
}

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("the account row opens Settings as one page, with who's signed in and Sign out once", async ({
    page,
  }) => {
    await signInAsDev(page)
    await openSettings(page)
    await expect(settings(page)).toBeVisible()
    await expect(page.getByRole("menu")).toHaveCount(0)
    await expect(settings(page).getByRole("searchbox")).toHaveCount(0)
    await expect(settings(page).getByRole("tablist")).toHaveCount(0)
    await expect(groups(page)).toHaveText(["Appearance", "Chats", "Usage"])
    await expect(settings(page)).toContainText("Dev")
    // Each test worker signs in as its own Dev (dev+N@chat.test).
    await expect(settings(page)).toContainText(/dev(\+\d+)?@chat\.test/)

    // One Sign out, below the last group; it ends the session.
    const signOut = settings(page).getByRole("button", { name: "Sign out" })
    await expect(signOut).toHaveCount(1)
    const last = await heading(page, "Usage").boundingBox()
    expect((await signOut.boundingBox())?.y).toBeGreaterThan(last?.y ?? 0)
    await signOut.click()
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
    await expectCenteredOnTitle(page)
    await settings(page).getByRole("button", { name: "Close" }).click()
    await expect(settings(page)).toBeHidden()
    await expect(
      sidebar(page).getByRole("button", { name: "Dev", exact: true })
    ).toBeFocused()
  })

  test("the title stays put while the groups scroll", async ({ page }) => {
    await signInAsDev(page)
    await openSettings(page)
    const title = settings(page).getByRole("heading", { name: "Settings" })
    // Measured from the dialog's own top, which may still be sliding in.
    const offset = async () =>
      ((await title.boundingBox())?.y ?? 0) -
      ((await settings(page).boundingBox())?.y ?? 0)
    await expect.poll(offset).toBeGreaterThan(0)
    const before = await offset()
    await heading(page, "Usage").scrollIntoViewIfNeeded()
    expect(await offset()).toBeCloseTo(before, 0)
  })

  test("Appearance picks the theme and wraps long code lines", async ({
    page,
  }) => {
    await signInAsDev(page)
    await send(page, "Show me some markdown")
    const code = page.locator('[data-streamdown="code-block-body"] pre').first()
    await expect(code).toHaveCSS("white-space", "pre")

    await openSettings(page)
    const html = page.locator("html")
    const theme = settings(page).getByRole("radiogroup", { name: "Theme" })
    const dark = theme.getByRole("radio", { name: "Dark" })
    await expect(theme.getByRole("radio", { name: "Light" })).toBeChecked()
    await dark.click()
    await expect(dark).toBeChecked()
    await expect(html).toHaveAttribute("data-color-scheme", "dark")
    // D flips it back from the keyboard, with Settings closed.
    await page.keyboard.press("Escape")
    // D waits for the dialog to leave the page, not just for it to be out of sight.
    await expect(settings(page)).toHaveCount(0)
    await page.keyboard.press("d")
    await expect(html).not.toHaveAttribute("data-color-scheme", "dark")
    await openSettings(page)

    const wrap = settings(page).getByRole("switch", {
      name: "Wrap long code",
    })
    await expect(wrap).not.toBeChecked()
    // Its name works it too: the row is a Field.
    await settings(page).getByText("Wrap long code").click()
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
  test("an agent can turn on Wrap long code", async ({ page }) => {
    await signInAsDev(page)
    await openSettings(page)
    const wrap = settings(page).getByRole("switch", {
      name: "Wrap long code",
    })
    await expect(wrap).not.toBeChecked()
    // The agent learns of the switch a beat after it shows, as its part
    // registers, so wait for it there as an agent would.
    const refOf = () =>
      page.evaluate(
        () =>
          window.agent
            .snapshot()
            .find((part) => part.label === "Wrap long code")?.ref ?? ""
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

  test("Chats' response style reaches the model and stays saved", async ({
    page,
  }) => {
    await signInAsDev(page)
    const openCustomize = async () => {
      await openSettings(page)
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
    await overlaysGone(page)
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
    const usage = group(page, "Usage")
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

  test.describe("when a request fails", () => {
    test.use({ allowedProblems: [/Failed to load resource|Failed to fetch/] })

    test("a failed Sign out says so and stays signed in", async ({ page }) => {
      await signInAsDev(page)
      await openSettings(page)
      await page.route("**/api/auth/sign-out", (route) => route.abort())
      await settings(page).getByRole("button", { name: "Sign out" }).click()
      await expect(
        page.getByRole("region", { name: "Notifications" })
      ).toContainText("Couldn't sign out")
      await expect(page).not.toHaveURL(/\/sign-in$/)
    })

    test("a failed save names what it was saving", async ({ page }) => {
      await signInAsDev(page)
      const { style, words } = await openCustomize(page)
      await style.click()
      const styleSaved = page.waitForResponse(/update-user/)
      await page.getByRole("option", { name: "Custom" }).click()
      await expect(words).toBeVisible()
      // Let the style save land first, or the reset below can overtake it and leave the account on Custom.
      await styleSaved
      await page.route("**/api/auth/update-user", (route) => route.abort())
      const notices = page.getByRole("region", { name: "Notifications" })
      await words.fill("Reply in haiku.")
      await expect(notices).toContainText(
        "Couldn't save your custom instructions"
      )
      await page.unroute("**/api/auth/update-user")
      await resetCustomize(page)
    })
  })

  test("the last words typed save as Settings closes", async ({ page }) => {
    await signInAsDev(page)
    const { style, words } = await openCustomize(page)
    await style.click()
    const styleSaved = page.waitForResponse(/update-user/)
    await page.getByRole("option", { name: "Custom" }).click()
    await styleSaved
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

  async function openSettingsOnPhone(page: Page) {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await hydrated(page)
    await drawer.getByRole("button", { name: "Dev", exact: true }).tap()
    await expect(settings(page)).toBeVisible()
    return drawer
  }

  const row = (page: Page, name: string) =>
    settings(page).getByRole("button", { name: new RegExp(`^${name}`) })
  const back = (page: Page) =>
    settings(page).getByRole("button", { name: "Back" })

  test("it opens as a sheet on a list: who's signed in, a row for each group and Sign out", async ({
    page,
  }) => {
    await openSettingsOnPhone(page)
    const sheet = settings(page)
    await expect(sheet).toHaveAttribute("data-presentation", "sheet")
    await expect(page.getByRole("menu")).toHaveCount(0)
    await expect(sheet).toContainText("Dev")
    await expect(sheet).toContainText(/dev(\+\d+)?@chat\.test/)
    for (const name of ["Appearance", "Chats", "Usage"]) {
      await expect(row(page, name)).toBeVisible()
    }
    // Appearance shows the theme it holds.
    await expect(row(page, "Appearance")).toContainText("Light")
    await expect(sheet.getByRole("button", { name: "Sign out" })).toBeVisible()
    // The controls live on the pages, not the list.
    await expect(sheet.getByRole("radiogroup", { name: "Theme" })).toHaveCount(
      0
    )
    await expect(sheet.getByRole("switch")).toHaveCount(0)
    await expect(sheet.getByRole("button", { name: "Back" })).toHaveCount(0)
  })

  test("a row opens its page, which slides in with Back and a centered title, and Back returns to the list", async ({
    page,
  }) => {
    await openSettingsOnPhone(page)
    const sheet = settings(page)
    await row(page, "Appearance").tap()
    const appearance = group(page, "Appearance")
    await expect(
      appearance.getByRole("heading", { name: "Appearance" })
    ).toBeInViewport()
    await expect(
      appearance.getByRole("heading", { name: "Appearance" })
    ).toBeVisible()
    await expect(sheet.getByRole("radiogroup", { name: "Theme" })).toBeVisible()
    await expect(
      sheet.getByRole("switch", { name: "Wrap long code" })
    ).toBeVisible()
    await expect(row(page, "Chats")).toHaveCount(0)

    await expectCenteredInSheet(
      page,
      appearance.getByRole("heading", { name: "Appearance" })
    )

    await back(page).tap()
    await expect(back(page)).toHaveCount(0)
    await expect(row(page, "Appearance")).toBeVisible()
    await expect(sheet.getByRole("radiogroup", { name: "Theme" })).toHaveCount(
      0
    )
  })

  test("each group's controls are on exactly one page", async ({ page }) => {
    await openSettingsOnPhone(page)
    const sheet = settings(page)
    const controls = {
      Appearance: [
        sheet.getByRole("radiogroup", { name: "Theme" }),
        sheet.getByRole("switch", { name: "Wrap long code" }),
      ],
      Chats: [
        sheet.getByRole("radiogroup", { name: "Sort chats by" }),
        sheet.getByRole("combobox", { name: /^Response style/ }),
      ],
      Usage: [sheet.getByText("All time")],
    }
    for (const [name, found] of Object.entries(controls)) {
      await row(page, name).tap()
      for (const control of found) await expect(control).toBeVisible()
      await back(page).tap()
      await expect(back(page)).toHaveCount(0)
      await expect(row(page, name)).toBeVisible()
    }
  })

  test("the list keeps its place when a page goes back", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 })
    await openSettingsOnPhone(page)
    const usage = row(page, "Usage")
    await usage.scrollIntoViewIfNeeded()
    const before = (await usage.boundingBox())?.y ?? 0
    await usage.tap()
    await back(page).tap()
    await expect(usage).toBeVisible()
    await expect
      .poll(async () => (await usage.boundingBox())?.y ?? 0)
      .toBeCloseTo(before, 0)
  })

  test("Escape and the browser's Back step out of a page before the sheet closes", async ({
    page,
  }) => {
    await openSettingsOnPhone(page)
    const sheet = settings(page)

    await row(page, "Chats").tap()
    await expect(back(page)).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(row(page, "Chats")).toBeVisible()
    await expect(back(page)).toHaveCount(0)
    await expect(sheet).toBeVisible()

    await row(page, "Usage").tap()
    await expect(back(page)).toBeVisible()
    await page.goBack()
    await expect(row(page, "Usage")).toBeVisible()
    await expect(sheet).toBeVisible()

    // From the list, both close it.
    await page.keyboard.press("Escape")
    await expect(sheet).toBeHidden()
  })

  test("a page slides in and out by translate, rather than appearing at once", async ({
    page,
  }) => {
    await openSettingsOnPhone(page)
    await page.evaluate(() => {
      const runs: string[] = []
      Object.assign(window, { slides: runs })
      document.addEventListener("transitionrun", (event) => {
        if (event.propertyName === "translate") runs.push(event.propertyName)
      })
    })
    const slides = () =>
      page.evaluate(() =>
        "slides" in window && Array.isArray(window.slides)
          ? window.slides.length
          : 0
      )
    await row(page, "Appearance").tap()
    await expect.poll(slides).toBeGreaterThan(0)
    const opened = await slides()
    await back(page).tap()
    await expect.poll(slides).toBeGreaterThan(opened)
  })

  test("a quick Back, even while the page is still sliding in, returns to the list", async ({
    page,
  }) => {
    await openSettingsOnPhone(page)
    const sheet = settings(page)
    for (let turn = 0; turn < 4; turn++) {
      await row(page, "Chats").tap()
      // Where the button is right now, as a finger aims at it: no waiting for the slide to settle.
      await expect(back(page)).toBeVisible()
      await back(page).tap({ force: true })
      await expect(row(page, "Chats")).toBeVisible()
      await expect(back(page)).toHaveCount(0)
      await expect(sheet).toBeVisible()
    }
  })

  test("closing after a page leaves no history entry behind", async ({
    page,
  }) => {
    await openSettingsOnPhone(page)
    await row(page, "Chats").tap()
    await back(page).tap()
    await expect(back(page)).toHaveCount(0)
    await settings(page).getByRole("button", { name: "Close" }).tap()
    await expect(settings(page)).toHaveCount(0)
    await expect
      .poll(() => page.evaluate(() => history.state?.overlays ?? 0))
      .toBe(0)
  })

  test("Settings reopens after closing from a page, as often as it is opened", async ({
    page,
  }) => {
    const drawer = await openSettingsOnPhone(page)
    const account = drawer.getByRole("button", { name: "Dev", exact: true })
    for (let turn = 0; turn < 3; turn++) {
      await row(page, "Usage").tap()
      await expect(back(page)).toBeVisible()
      // Out of the page by Escape, then closed by Escape.
      await page.keyboard.press("Escape")
      await expect(back(page)).toHaveCount(0)
      await page.keyboard.press("Escape")
      await expect(settings(page)).toHaveCount(0)
      await account.tap()
      await expect(settings(page)).toBeVisible()
      await expect(row(page, "Usage")).toBeVisible()
    }
  })

  test("its title is centered, and Close is a round button at the start that closes it", async ({
    page,
  }) => {
    const drawer = await openSettingsOnPhone(page)
    const sheet = settings(page)
    const title = sheet.getByRole("heading", { name: "Settings" })
    const close = sheet.getByRole("button", { name: "Close" })
    await expectCenteredInSheet(page, title)
    const closeBox = await close.boundingBox()
    expect((closeBox?.x ?? 0) + (closeBox?.width ?? 0)).toBeLessThan(
      (await title.boundingBox())?.x ?? 0
    )
    expect(closeBox?.width).toBeCloseTo(closeBox?.height ?? 0, 0)
    await expectCenteredOnTitle(page)
    await close.tap()
    await expect(sheet).toBeHidden()
    await expect(
      drawer.getByRole("button", { name: "Dev", exact: true })
    ).toBeFocused()
  })

  test("Sign out is on the list, once, and ends the session", async ({
    page,
  }) => {
    await openSettingsOnPhone(page)
    const signOut = settings(page).getByRole("button", { name: "Sign out" })
    await expect(signOut).toHaveCount(1)
    await signOut.tap()
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test("its cards are filled, with no outline", async ({ page }) => {
    await openSettingsOnPhone(page)
    const card = settings(page).locator("[data-slot=card]").first()
    await expect(card).toHaveCSS("border-top-width", "0px")
    await expect(card).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  })
})
