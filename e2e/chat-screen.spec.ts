import type { Locator, Page } from "@playwright/test"

import {
  expect,
  fakeKeyboard,
  longPress,
  questions,
  send,
  settled,
  signInAsDev,
  test,
} from "./session"

// The chat screen's feel, as the archived Chat had it: where a new chat's
// greeting sits, what a tap does to the composer on a phone, the waiting
// marker before a reply's first word, a saved chat opening at your last
// message with a way to jump to the latest, and Send's tooltip.

const phone = {
  viewport: { width: 393, height: 659 },
  hasTouch: true,
  isMobile: true,
}

// The composer is docked at the bottom of the page area, with the greeting
// above it.
async function expectDocked(page: Page) {
  const box = async (selector: string) =>
    (await page.locator(selector).boundingBox()) ?? {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    }
  const [heading, form, main] = await Promise.all([
    box("h1"),
    box("form"),
    box("main"),
  ])
  expect(heading.y + heading.height).toBeLessThanOrEqual(form.y)
  // 24px under the composer, as in a saved chat.
  expect(main.y + main.height - (form.y + form.height)).toBe(24)
}

const ringOf = (page: Page) =>
  page
    .getByRole("textbox", { name: "Message" })
    .evaluate(
      (field) => getComputedStyle(field.closest("form") ?? field).boxShadow
    )

test.describe("on a phone", () => {
  test.use(phone)

  test("the composer stays docked at the bottom while it grows", async ({
    page,
  }) => {
    await signInAsDev(page)
    const bottom = async () => {
      const form = await page.locator("form").boundingBox()
      return (form?.y ?? 0) + (form?.height ?? 0)
    }
    const before = await bottom()
    await page
      .getByRole("textbox", { name: "Message" })
      .fill("one\ntwo\nthree\nfour")
    expect(await bottom()).toBe(before)
  })

  test("on a short screen the starters give way and the composer stays whole", async ({
    page,
  }) => {
    await signInAsDev(page)
    const starters = page.getByRole("list", { name: "Starters" })
    await expect(starters).toBeVisible()
    for (const height of [380, 260]) {
      await page.setViewportSize({ width: 393, height })
      await expect(starters).toBeHidden()
      for (const part of [
        page.getByRole("button", { name: "Send" }),
        page.locator("form"),
      ]) {
        const box = await part.boundingBox()
        expect((box?.y ?? 999) + (box?.height ?? 0)).toBeLessThanOrEqual(height)
      }
    }
  })

  test("the composer rests as one row and grows to two when focused or holding text", async ({
    page,
  }) => {
    await signInAsDev(page)
    const field = page.getByRole("textbox", { name: "Message" })
    const box = async (locator: ReturnType<Page["locator"]>) =>
      (await locator.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }
    const attach = page.getByRole("button", { name: "Attach" })
    const send = page.getByRole("button", { name: "Send" })
    const model = page.getByRole("combobox", { name: /^Model: / })
    const form = page.locator("form")
    const bottom = async () => {
      const { y, height } = await box(form)
      return y + height
    }
    const docked = await bottom()

    // At rest: + , the text and Send share one row, and the model waits out of sight.
    await expect(model).toBeHidden()
    const rest = await box(form)
    expect(rest.height).toBe(50)
    const row = async () => {
      const [a, t, s] = [await box(attach), await box(field), await box(send)]
      expect(a.x + a.width).toBeLessThanOrEqual(t.x)
      expect(t.x + t.width).toBeLessThanOrEqual(s.x)
      expect(Math.abs(a.y + a.height / 2 - (s.y + s.height / 2))).toBeLessThan(
        1
      )
    }
    await row()

    // Focus grows it to two rows (the text, then + the model and Send), growing upward.
    await field.focus()
    await expect(model).toBeVisible()
    const rows = async () => {
      const text = await box(field)
      expect(text.width).toBe((await box(form)).width - 24 - 2)
      expect(text.y + text.height).toBeLessThanOrEqual((await box(attach)).y)
      expect((await box(send)).y).toBe((await box(attach)).y)
    }
    await rows()
    const fullHeight = (await box(form)).height
    expect(fullHeight).toBe(90)
    expect(await bottom()).toBe(docked)
    await field.fill("What's the difference between these two pictures?")
    await rows()
    expect((await box(form)).height).toBeGreaterThanOrEqual(fullHeight)

    // Text keeps it open without focus; emptying and blurring rests it again.
    await field.blur()
    await expect(model).toBeVisible()
    await field.fill("")
    await field.blur()
    await expect(model).toBeHidden()
    await expect(form).toHaveJSProperty("offsetHeight", 50)
    await row()
  })

  test("the new chat sits like the archive's, and a tap doesn't ring the composer", async ({
    page,
  }) => {
    await signInAsDev(page)
    const field = page.getByRole("textbox", { name: "Message" })
    await expect(field).not.toBeFocused()

    // The composer is docked at the bottom, the greeting above it; the
    // composer is 24px in from each edge.
    await expectDocked(page)
    const composer = await page.locator("form").boundingBox()
    expect(composer?.x).toBe(24)
    expect(composer?.width).toBe(393 - 48)
    expect(composer?.height).toBe(50)
    const sendButton = await page
      .getByRole("button", { name: "Send" })
      .boundingBox()
    expect(sendButton?.width).toBe(32)

    // Tapping the page leaves the composer alone; tapping the composer
    // focuses it without a ring.
    await page.getByRole("heading").tap()
    await expect(field).not.toBeFocused()
    await field.tap()
    await expect(field).toBeFocused()
    expect(await ringOf(page)).toBe("none")
    // Moving the caret is typing, not keyboard navigation.
    await page.keyboard.type("Hi")
    await page.keyboard.press("ArrowLeft")
    expect(await ringOf(page)).toBe("none")
  })

  test("a long draft leaves the thread in view above the keyboard", async ({
    page,
  }) => {
    await signInAsDev(page)
    await send(page, "Hello")
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
    // About what an iPhone shows with its keyboard up.
    await page.setViewportSize({ width: 393, height: 500 })
    await page
      .getByRole("textbox", { name: "Message" })
      .fill(Array.from({ length: 40 }, (_, i) => `line ${i}`).join("\n"))
    const log = await page.getByRole("log", { name: "Messages" }).boundingBox()
    expect(log?.height).toBeGreaterThan(150)
  })

  test("the header stays on screen while the keyboard is up", async ({
    page,
  }) => {
    await signInAsDev(page)
    await send(page, "Hello")
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
    // iOS doesn't shrink the page for its keyboard: it pans the part on
    // screen down to show the field, which would carry the header off the
    // top. Chromium can't pan, so this sets what ui-sdk's bindViewport
    // measures on an iPhone: 359px left above the keyboard, panned 300px
    // (lib/keyboard-fit.ts has the rules).
    const top = 300
    const height = 359
    await page.evaluate(
      ([top, height]) => {
        const root = document.documentElement
        root.dataset.keyboardFit = ""
        root.style.setProperty("--keyboard-fit-top", `${top}px`)
        root.style.setProperty("--keyboard-fit-height", `${height}px`)
      },
      [top, height]
    )
    const sidebar = await page
      .getByRole("button", { name: "Open sidebar" })
      .boundingBox()
    expect(sidebar?.y).toBeGreaterThanOrEqual(top)
    const composer = await page.locator("form").boundingBox()
    if (composer === null) throw new Error("The composer has no box")
    expect(composer.y + composer.height).toBeLessThanOrEqual(top + height)
    const log = await page.getByRole("log", { name: "Messages" }).boundingBox()
    expect(log?.y).toBeGreaterThanOrEqual(top)
  })

  test("with the keyboard up the screens keep no bottom edge padding", async ({
    page,
  }) => {
    // Set as the "header stays on screen" test does: Chromium has no iOS
    // keyboard. The home indicator's inset is under the keyboard then, and
    // so is the screen's edge (#488).
    const keyboardUp = () =>
      page.evaluate(() => {
        const root = document.documentElement
        root.dataset.keyboardFit = ""
        root.style.setProperty("--keyboard-fit-top", "0px")
        root.style.setProperty("--keyboard-fit-height", "416px")
      })
    await signInAsDev(page)
    const newChat = page.locator(".safe-area", {
      has: page.getByRole("textbox", { name: "Message" }),
    })
    await expect(newChat).not.toHaveCSS("padding-bottom", "0px")
    await keyboardUp()
    await expect(newChat).toHaveCSS("padding-bottom", "0px")
    await page.evaluate(() =>
      document.documentElement.removeAttribute("data-keyboard-fit")
    )
    await send(page, "Hello")
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
    const main = page.locator("main#main")
    await expect(main).not.toHaveCSS("padding-bottom", "0px")
    await keyboardUp()
    await expect(main).toHaveCSS("padding-bottom", "0px")
  })

  test("focusing a field hides it from iOS's pan for one frame", async ({
    page,
  }) => {
    await signInAsDev(page)
    await send(page, "Hello")
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
    // iOS pans the page to show a covered field, which dropped the chat and put Search off screen (#398). Chromium
    // can't pan, so this checks what iOS measures: the field above the screen as it takes focus, back a frame later.
    // The empty composer grows from one row to two as it takes focus, so the docked form's bottom stands for "back".
    const field = page.getByRole("textbox", { name: "Message" })
    const { before, during, after } = await field.evaluate(async (el) => {
      el.blur()
      const form = el.closest("form") ?? el
      const bottom = () => form.getBoundingClientRect().bottom
      const before = bottom()
      el.focus()
      const during = el.getBoundingClientRect().bottom
      await new Promise(requestAnimationFrame)
      return { before, during, after: bottom() }
    })
    expect(before).toBeGreaterThan(0)
    expect(during).toBeLessThan(0)
    expect(after).toBe(before)
  })

  test("a question being edited rises above the keyboard", async ({ page }) => {
    await signInAsDev(page)
    await send(page, "markdown")
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
    await longPress(page, questions(page).first())
    await page.getByRole("menuitem", { name: "Edit" }).tap()
    const field = page.getByRole("textbox", { name: "Edit question" })
    await expect(field).toBeFocused()
    // The field is out of sight for the frame it takes focus; the keyboard opens after that.
    await settled(page)
    // Scrolled low on the screen, where the keyboard opens over it: Chromium has none, so this shrinks what
    // ui-sdk's bindViewport measures.
    const height = 300
    await field.evaluate((el) => {
      const log = el.closest("[role=log]")
      const thread = log?.firstElementChild
      if (log && thread instanceof HTMLElement) {
        thread.style.paddingTop = "420px"
        log.scrollTop = 0
      }
    })
    await fakeKeyboard(page, height)
    await expect(page.locator("html")).toHaveAttribute("data-keyboard-fit")
    // Its Save shows too, clear of the composer.
    const bottomOf = (locator: Locator) =>
      locator.evaluate((el) => el.getBoundingClientRect().bottom)
    const save = page
      .getByRole("group", { name: "Editing your message" })
      .getByRole("button", { name: "Save" })
    const log = page.getByRole("log", { name: "Messages" })
    await expect.poll(() => bottomOf(log)).toBeLessThan(height)
    const bottom = await bottomOf(log)
    await expect.poll(() => bottomOf(save)).toBeLessThanOrEqual(bottom)
  })

  test("a drag in a field pans nothing unless the field scrolls", async ({
    page,
  }) => {
    await signInAsDev(page)
    await send(page, "Hello")
    await expect(page.getByRole("article", { name: "Reply" })).toContainText(
      "Done."
    )
    const field = page.getByRole("textbox", { name: "Message" })
    await field.tap()
    await expect(field).toHaveCSS("touch-action", "pinch-zoom")
    await field.fill("line\n".repeat(40))
    await expect(field).toHaveCSS("touch-action", "auto")
    await field.fill("line")
    await expect(field).toHaveCSS("touch-action", "pinch-zoom")
    // Cleared by a send, which fires no input event.
    await field.fill("line\n".repeat(40))
    await expect(field).toHaveCSS("touch-action", "auto")
    // The field's growth is drawn before the send shrinks it, or there's no size change to see.
    await settled(page)
    await field.evaluate((el) => el.closest("form")?.requestSubmit())
    await expect(field).toHaveValue("")
    await expect(field).toHaveCSS("touch-action", "pinch-zoom")
  })

  test("a page panned by a drag with the keyboard up goes back", async ({
    page,
  }) => {
    await signInAsDev(page)
    const field = page.getByRole("textbox", { name: "Message" })
    await field.tap()
    await expect(field).toBeFocused()
    // What iOS leaves after a drag in the field: the page scrolled, so Search would open above the screen. Scroll
    // before the mark: with no keyboard here, a scroll clears it.
    await page.evaluate(async () => {
      document.body.style.minHeight = "200vh"
      await new Promise((resolve) => {
        window.addEventListener("scroll", resolve, { once: true })
        window.scrollTo(0, 172)
      })
      document.documentElement.dataset.keyboardFit = ""
    })
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  })

  test("a long press on a chat row doesn't select its title", async ({
    page,
  }) => {
    await signInAsDev(page)
    await page.getByRole("button", { name: "Open sidebar" }).tap()
    const row = page.getByRole("link", { name: "Seeded pinned" })
    await expect(row).toBeVisible()
    // iOS's callout (-webkit-touch-callout) is set beside it; Chromium
    // doesn't compute it, so only the selection is checked here.
    expect(await row.evaluate((el) => getComputedStyle(el).userSelect)).toBe(
      "none"
    )
  })
})

test("keyboard focus rings the composer", async ({ page }) => {
  await signInAsDev(page)
  // Tab past the sidebar's New Chat and chat rows to the composer, one
  // press per try with no wait between: toPass's default back-off waits a
  // second per press once it's warmed up, which ran past the test's 30 s.
  const field = page.getByRole("textbox", { name: "Message" })
  await expect(async () => {
    await page.keyboard.press("Tab")
    await expect(field).toBeFocused({ timeout: 100 })
  }).toPass({ intervals: [0] })
  expect(await ringOf(page)).not.toBe("none")
})

test("a reply shows the waiting marker until its first word", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "Hello (paced)")
  const waiting = page.getByRole("status").filter({ hasText: "Thinking" })
  await expect(waiting).toBeVisible()
  await expect(page.getByRole("article", { name: "Reply" })).toContainText(
    "mock"
  )
  await expect(waiting).toBeHidden()
})

test("a saved chat opens at the last message, with a jump to the latest", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await signInAsDev(page)
  await send(page, "Hello")
  const reply = page.getByRole("article", { name: "Reply" })
  // The reply is revealed at a reading pace, which a busy runner stretches
  // past the default 5 s, as the markdown reply below allows for too.
  await expect(reply).toContainText("Done.", { timeout: 15_000 })
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  // The markdown reply is longer than the screen.
  await send(page, "Now some markdown")
  await expect(reply).toHaveCount(2)
  await expect(reply.last()).toContainText("Done.", { timeout: 15_000 })
  const thread = page.getByRole("log", { name: "Messages" })

  await page.reload()
  const last = page.getByRole("article", { name: "Your message" }).last()
  await expect(last).toHaveText("Now some markdown")
  // The last question sits at the top, 24px under the phone's header (the
  // thread scrolls under it), its reply reading from the start.
  await expect(async () => {
    const top = (await thread.boundingBox())?.y ?? 0
    const y = (await last.boundingBox())?.y ?? Infinity
    expect(Math.round(y - top)).toBe(80)
  }).toPass()

  const jump = page.getByRole("button", { name: "Jump to latest" })
  await expect(jump).not.toHaveAttribute("inert")
  // A round glass button at the end of the column, not centered on the text.
  const box = await jump.boundingBox()
  expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeGreaterThan(195)
  expect(Math.round(box?.width ?? 0)).toBe(Math.round(box?.height ?? 1))
  // The blur edge shows only once the thread has scrolled under the header.
  const edge = thread.locator("xpath=../div[@aria-hidden='true'][1]")
  await expect(edge).toHaveCSS("opacity", "1")
  await thread.evaluate((el) => el.scrollTo({ top: 0 }))
  await expect(edge).toHaveCSS("opacity", "0")
  await jump.click()
  await expect(page.getByText("Done.").last()).toBeInViewport()
  // Faded out and inert: out of reach until there's more below again.
  await expect(jump).toHaveAttribute("inert")
})

test("Send is named in a tooltip, even before there's anything to send", async ({
  page,
}) => {
  await signInAsDev(page)
  const sendButton = page.getByRole("button", { name: "Send" })
  // Still in the Tab order while there's nothing to send, so keyboards
  // reach its tooltip too.
  await expect(sendButton).toHaveAttribute("aria-disabled", "true")
  await page.getByRole("combobox", { name: "Model" }).focus()
  // Private sits between the model and Send on a new chat.
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await expect(sendButton).toBeFocused()
  await expect(page.getByRole("tooltip")).toHaveText("Send")
  await sendButton.click({ force: true })
  await expect(page).toHaveURL(/\/$/)
})

test("on a computer the last question rests 80px down, under the title", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await signInAsDev(page)
  await send(page, "Hello")
  await expect(page.getByRole("article", { name: "Reply" })).toContainText(
    "Done."
  )
  await page.reload()
  const question = page.getByRole("article", { name: "Your message" })
  await expect
    .poll(async () => Math.round((await question.boundingBox())?.y ?? 0))
    .toBe(80)
})

test.describe("on a phone, with the keyboard up", () => {
  test.use(phone)

  // A tap on Send or Stop leaves the field focused, so iOS keeps its
  // keyboard up: dropping it would resize the page between the finger
  // going down and the tap, and move the button out from under it (#477).
  test("Send and Stop keep the field focused", async ({ page }) => {
    await signInAsDev(page)
    await send(page, "First (paced)")
    const message = page.getByRole("textbox", { name: "Message" })
    await message.tap()
    await page.getByRole("button", { name: "Stop", exact: true }).tap()
    await expect(message).toBeFocused()
    await message.fill("Second")
    await page.getByRole("button", { name: "Send", exact: true }).tap()
    await expect(message).toHaveValue("")
    await expect(message).toBeFocused()
  })

  // One tap on the model pill opens the picker, with the draft kept (#522).
  // On an iPhone the press used to move focus to the pill, which dropped the
  // keyboard and moved the pill before the tap landed, so it took two. The
  // press no longer takes focus (`keepFocus`); the keyboard still closes once
  // the list takes focus, on purpose. Playwright has no iOS keyboard, so this
  // checks the press is default-prevented and that one tap opens the list.
  test("one tap on the model pill opens the picker and keeps the draft", async ({
    page,
  }) => {
    await signInAsDev(page)
    const message = page.getByRole("textbox", { name: "Message" })
    await message.tap()
    await message.fill("A draft")
    const pill = page.getByRole("combobox", { name: /^Model: / })
    const proceeds = await pill.evaluate((el) =>
      el.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, cancelable: true })
      )
    )
    expect(proceeds).toBe(false)
    await pill.tap()
    await expect(page.locator('[data-slot="select-content"]')).toBeVisible()
    await page.getByRole("option", { name: "Ultra" }).tap()
    await expect(pill).toContainText("Ultra")
    await expect(message).toHaveValue("A draft")
  })
})
