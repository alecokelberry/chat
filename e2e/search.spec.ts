import { readFileSync } from "node:fs"

import type { Page } from "@playwright/test"

import {
  closeDeleteToast,
  closeKeyboard,
  expect,
  hydrated,
  expectFillsScreen,
  fakeKeyboard,
  findWords,
  madeUpWord,
  openDrawer,
  overlaysGone,
  pick,
  questions,
  replies,
  send,
  sidebar,
  settled,
  signInAsDev,
  tapInSheet,
  test,
} from "./session"

// Search (src/components/chat/search.tsx, search-chats.tsx): ⌘K or a search icon opens it,
// a dialog on a computer and a sheet on a phone. With nothing typed it
// lists the chats grouped like the sidebar; typing narrows them by title,
// fuzzily, with the matched letters in bold, and Enter or a click opens
// one. Dev's chats come from e2e/seed.sql ("Seeded …"); other tests add
// chats as Dev at the same time, so these look for their own rows. From
// two letters it also finds chats by their messages' words
// (src/lib/chat/message-index.ts), under Messages with the matching line;
// these use made-up words no other test sends, and the mock's
// "(backwards …)" for a word only a reply holds. With 1,000 chats, and
// another user's words: e2e/sidebar.spec.ts.

const dialog = (page: Page) => page.getByRole("dialog", { name: "Search" })
const field = (page: Page) =>
  page.getByRole("combobox", { name: "Search chats" })
const messages = (page: Page) =>
  dialog(page).getByRole("group", { name: "Messages" })

/** Sends `text` in a new chat and waits for the reply; the chat's path. */
async function chatSaying(page: Page, text: string) {
  await send(page, text)
  await expect(replies(page)).toHaveText([/Done\.$/])
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  return new URL(page.url()).pathname
}

test("⌘K opens Search, typing narrows by title, and Enter opens the chat", async ({
  page,
}) => {
  await signInAsDev(page)
  await page.keyboard.press("ControlOrMeta+k")
  await expect(field(page)).toBeFocused()
  await expect(field(page)).toHaveValue("")
  // Nothing typed: the actions, New Chat highlighted, then the chats.
  await expect(
    dialog(page).getByRole("option", { name: "New Chat", exact: true })
  ).toHaveAttribute("aria-selected", "true")
  await expect(
    dialog(page).getByRole("group", { name: "Chats" })
  ).toContainText("Seeded pinned")

  // Fuzzy: the letters in order, across words.
  await field(page).fill("sdkpt")
  const kept = dialog(page).getByRole("option", { name: "Seeded kept title" })
  await expect(kept).toBeVisible()
  await expect(kept.locator("strong").first()).toHaveText("S")
  await expect(dialog(page).getByRole("option")).toHaveCount(1)

  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/c\/00000000-0000-4000-8000-000000000006$/)
  await expect(dialog(page)).toHaveCount(0)
})

// Grok's palette: actions first, with their keys, then chats with how
// long ago; Tab jumps to the next section, Shift+Tab back; typing ranks a
// matching action first, and Enter runs it.
test("actions come first, Tab moves between sections, and New Chat runs", async ({
  page,
}) => {
  await signInAsDev(page)
  await page
    .getByRole("navigation", { name: "Chats" })
    .getByRole("link", { name: "Seeded pinned" })
    .click()
  await expect(page).toHaveURL(/\/c\//)
  await page.keyboard.press("ControlOrMeta+k")
  const newChat = dialog(page).getByRole("option", {
    name: "New Chat",
    exact: true,
  })
  await expect(newChat).toHaveAttribute("aria-selected", "true")
  await expect(newChat.locator("kbd")).toHaveText([/^(⌘|Ctrl)$/, "J"])
  await expect(field(page)).toHaveAttribute(
    "placeholder",
    "Search or type an action…"
  )
  const chats = dialog(page).getByRole("group", { name: "Chats" })
  await expect(chats.getByRole("option").first()).toHaveText(
    /\d+(m|h|d|w|mo|y)$|now$/
  )

  await page.keyboard.press("Tab")
  await expect(field(page)).toBeFocused()
  await expect(chats.getByRole("option").first()).toHaveAttribute(
    "aria-selected",
    "true"
  )
  await page.keyboard.press("Tab")
  await expect(newChat).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("Shift+Tab")
  await expect(chats.getByRole("option").first()).toHaveAttribute(
    "aria-selected",
    "true"
  )

  await field(page).fill("new ch")
  await expect(dialog(page).getByRole("option").first()).toHaveText(/^New Chat/)
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/$/)
  await expect(dialog(page)).toHaveCount(0)
})

test("Enter on a result leaves focus in the chat's composer (#613)", async ({
  page,
}) => {
  await signInAsDev(page)
  const word = madeUpWord()
  await chatSaying(page, `Keep ${word} in mind`)
  await page.goto("/")
  await hydrated(page)
  await findWords(page, word)
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/c\//)
  await expect(page.getByRole("textbox", { name: "Message" })).toBeFocused()
  await page.keyboard.type("hello")
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
    "hello"
  )
})

test("⌘K again or Escape closes it, even with text typed", async ({ page }) => {
  await signInAsDev(page)
  await page.keyboard.press("ControlOrMeta+k")
  await field(page).fill("seeded")
  await page.keyboard.press("Escape")
  await expect(dialog(page)).toHaveCount(0)

  // Each open starts empty.
  await page.keyboard.press("ControlOrMeta+k")
  await expect(field(page)).toHaveValue("")
  await page.keyboard.press("ControlOrMeta+k")
  await expect(dialog(page)).toHaveCount(0)
})

test("Search opens empty even while it's still closing", async ({ page }) => {
  await signInAsDev(page)
  await page.keyboard.press("ControlOrMeta+k")
  await field(page).fill("seeded")
  // No wait for the close: the dialog is still on its way out (#497).
  await page.keyboard.press("Escape")
  await page.keyboard.press("ControlOrMeta+k")
  await expect(field(page)).toHaveValue("")
})

test("the search icon opens it, and a click on a chat goes there", async ({
  page,
}) => {
  await signInAsDev(page)
  const button = page
    .getByRole("navigation", { name: "Chats" })
    .getByRole("button", { name: "Search" })
  await button.click()
  await field(page).fill("seeded pinned")
  await dialog(page).getByRole("option", { name: "Seeded pinned" }).click()
  await expect(page).toHaveURL(/\/c\/00000000-0000-4000-8000-000000000005$/)
  await expect(dialog(page)).toHaveCount(0)
})

// The rail has no room beside its toggle, so Search sits above New Chat:
// one Search there, named, with its tooltip beside it, and it opens.
test("the collapsed rail has one Search, above New Chat", async ({ page }) => {
  await signInAsDev(page)
  const nav = page.getByRole("navigation", { name: "Chats" })
  await nav.getByRole("button", { name: "Sidebar" }).click()
  const search = nav.getByRole("button", { name: "Search" })
  await expect(search).toHaveCount(1)
  const newChat = nav.getByRole("link", { name: "New Chat" })
  const [above, below] = await Promise.all([
    search.boundingBox(),
    newChat.boundingBox(),
  ])
  if (below === null || above === null) throw new Error("No boxes")
  expect(below.y).toBeGreaterThanOrEqual(above.y + above.height)
  await search.hover()
  const tip = page.getByRole("tooltip")
  await expect(tip).toContainText("Search")
  const [tipBox, iconBox] = await Promise.all([
    tip.boundingBox(),
    search.boundingBox(),
  ])
  if (tipBox === null || iconBox === null) throw new Error("No boxes")
  expect(tipBox.x).toBeGreaterThan(iconBox.x + iconBox.width)
  await search.click()
  await expect(dialog(page)).toBeVisible()
})

test("no match says so", async ({ page }) => {
  await signInAsDev(page)
  await page.keyboard.press("ControlOrMeta+k")
  await field(page).fill("zzqxv")
  await expect(dialog(page)).toContainText("No chats match “zzqxv”")
  await expect(dialog(page).getByRole("option")).toHaveCount(0)
})

test.describe("a query nothing matches", () => {
  test.use({ viewport: { width: 1024, height: 700 } })

  test("leaves the preview empty and wraps inside the list's column", async ({
    page,
  }) => {
    await signInAsDev(page)
    await page.keyboard.press("ControlOrMeta+k")
    // An action highlighted, so the preview says what it does ...
    await field(page).fill("files")
    const preview = dialog(page).getByRole("region", { name: "Preview" })
    await expect(preview).toContainText("Browse files")
    // ... until nothing is listed (#597, #615).
    const long = "x".repeat(300)
    await field(page).fill(long)
    const empty = dialog(page).getByText("No chats match")
    await expect(empty).toBeVisible()
    await expect(preview).toHaveText("")
    // The line wraps in its own column (#614), clear of the preview.
    const [line, pane] = await Promise.all([
      empty.boundingBox(),
      preview.boundingBox(),
    ])
    expect((line?.x ?? 0) + (line?.width ?? 0)).toBeLessThanOrEqual(
      pane?.x ?? 0
    )
  })
})

test.describe("a search that fails", () => {
  test.use({ allowedProblems: [/status of 500/] })

  test("drops the matches of the query before it (#596)", async ({ page }) => {
    await signInAsDev(page)
    const word = madeUpWord()
    await chatSaying(page, `Remember ${word} please`)
    await findWords(page, word)
    await expect(messages(page).getByRole("option")).toHaveCount(1)
    await page.route("**/_serverFn/**", (route) =>
      route.fulfill({ status: 500, body: "boom" })
    )
    await field(page).fill(`${word}z`)
    await expect(dialog(page)).toContainText("Couldn’t search messages")
    await expect(messages(page).getByRole("option")).toHaveCount(0)
  })
})

test("a word from a question or a reply finds its chat, with the line", async ({
  page,
}) => {
  await signInAsDev(page)
  const [asked, answered] = [madeUpWord(), madeUpWord()]
  const path = await chatSaying(
    page,
    `Where do ${asked} live? (backwards ${answered})`
  )

  // The last word typed is a prefix.
  await findWords(page, asked.slice(0, 6))
  const match = messages(page).getByRole("option")
  await expect(match).toHaveCount(1)
  await expect(match).toContainText(`Where do ${asked} live?`)
  await expect(match.locator("strong")).toHaveText(asked)

  // A word only the reply holds.
  const reversed = answered.split("").reverse().join("")
  await field(page).fill(reversed)
  await expect(messages(page).getByRole("option")).toHaveCount(1)
  await expect(messages(page).locator("strong")).toHaveText(reversed)

  // FTS5's own syntax is only text: no error, and the words still match.
  await field(page).fill(`"${asked}" -* NEAR(`)
  await expect(dialog(page)).toContainText("No chats match")
  await field(page).fill(`${asked}*"`)
  await expect(messages(page).getByRole("option")).toHaveCount(1)
  await expect(dialog(page)).not.toContainText("Couldn’t search messages")

  await messages(page).getByRole("option").click()
  await expect(page).toHaveURL(new RegExp(`${path}$`))
  await expect(dialog(page)).toHaveCount(0)
})

test("an image's or document's file name finds its chat, but not its text", async ({
  page,
}) => {
  await signInAsDev(page)
  const [named, inside, photo] = [madeUpWord(), madeUpWord(), madeUpWord()]
  await pick(page, [
    {
      name: `${named}-notes.txt`,
      mimeType: "text/plain",
      buffer: Buffer.from(`Only the file holds ${inside}.`),
    },
    {
      name: `${photo}.jpg`,
      mimeType: "image/jpeg",
      buffer: readFileSync("e2e/fixtures/small.jpg"),
    },
  ])
  await expect(
    page
      .getByRole("list", { name: "Attached files" })
      .getByText("Text", { exact: true })
  ).toBeVisible()
  await chatSaying(page, "Sum this up")
  // A later question says the file's word, so a search for it shows a
  // match once it has run: only that question, not the one with the file.
  await send(page, `Is ${inside} in it?`)
  await expect(replies(page)).toHaveText([/Done\.$/, /Done\.$/])

  await findWords(page, named)
  await expect(messages(page).getByRole("option")).toHaveCount(1)
  await findWords(page, photo)
  await expect(messages(page).getByRole("option")).toHaveCount(1)
  await findWords(page, inside)
  await expect(messages(page).getByRole("option")).toHaveCount(1)
  await expect(messages(page).getByRole("option")).toContainText(
    `Is ${inside} in it?`
  )
})

test("one letter searches titles only, and a title match comes first", async ({
  page,
}) => {
  await signInAsDev(page)
  // Seeded kept title's question (e2e/seed.sql) holds "zanzibarite"; its
  // title doesn't, so only its words find it.
  await findWords(page, "zanzibarite")
  await expect(messages(page).getByRole("option")).toHaveText(
    /^Seeded kept title.*zanzibarite crystals/
  )
  // A word in the title too: the title row, and no repeat below.
  await field(page).fill("seeded kept zanzibarite")
  await expect(messages(page)).toHaveCount(0)
  await field(page).fill("z")
  await expect(messages(page)).toHaveCount(0)
})

test("an edited question and a deleted chat stop matching", async ({
  page,
}) => {
  await signInAsDev(page)
  const [before, after] = [madeUpWord(), madeUpWord()]
  const path = await chatSaying(page, `Tell me about ${before}`)
  await findWords(page, before)
  await page.keyboard.press("Escape")
  await expect(dialog(page)).toHaveCount(0)

  await questions(page).first().hover()
  await page
    .getByRole("toolbar", { name: "Question actions" })
    .getByRole("button", { name: "Edit message" })
    .click()
  await page
    .getByRole("textbox", { name: "Edit question" })
    .fill(`Tell me about ${after}`)
  await page.keyboard.press("Enter")
  await expect(replies(page)).toHaveText([/Done\.$/])
  await findWords(page, after)
  await field(page).fill(before)
  await expect(dialog(page)).toContainText(`No chats match “${before}”`)
  await page.keyboard.press("Escape")
  await expect(dialog(page)).toHaveCount(0)

  await page.getByRole("button", { name: "Chat actions" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await closeDeleteToast(page)
  await expect(page).not.toHaveURL(new RegExp(`${path}$`))
  await page.keyboard.press("ControlOrMeta+k")
  await field(page).fill(after)
  await expect(dialog(page)).toContainText(`No chats match “${after}”`)
})

test("a computer previews the highlighted chat beside the list", async ({
  page,
}) => {
  await signInAsDev(page)
  const word = madeUpWord()
  await chatSaying(page, `Preview ${word} for me`)
  const preview = dialog(page).getByRole("region", { name: "Preview" })

  // Opened, the first chat is highlighted, and previewed.
  await page.keyboard.press("ControlOrMeta+k")
  const first = dialog(page).getByRole("option").first()
  await expect(first).toHaveAttribute("aria-selected", "true")
  await expect(field(page)).toHaveAttribute(
    "aria-activedescendant",
    (await first.getAttribute("id")) ?? ""
  )
  await expect(preview).toBeVisible()

  // A match by its words: its question and its reply, read-only.
  await findWords(page, word)
  await expect(preview.getByText(`Preview ${word} for me`)).toBeVisible()
  await expect(preview.getByRole("article", { name: "Reply" })).toContainText(
    "Done."
  )
  await expect(preview.getByRole("button")).toHaveCount(0)

  // A chat with nothing in it says so.
  await field(page).fill("seeded kept")
  await expect(preview).toHaveText("Seeded kept title has no messages yet")
})

test("a highlighted action says what it does in the same pane, and the dialog never moves", async ({
  page,
}) => {
  await signInAsDev(page)
  await page.keyboard.press("ControlOrMeta+k")
  const preview = dialog(page).getByRole("region", { name: "Preview" })
  await expect(preview).toHaveText("Start a blank chat")
  const before = await dialog(page).boundingBox()

  // Down through every action and into the chats: the box stays put.
  for (let step = 0; step < 8; step++) {
    await page.keyboard.press("ArrowDown")
    expect(await dialog(page).boundingBox()).toEqual(before)
  }
  await expect(preview).not.toHaveText("Start a blank chat")
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("ArrowUp")
  await expect(preview).not.toHaveText("")
  expect(await dialog(page).boundingBox()).toEqual(before)
})

test("Shift+F10 opens the highlighted result's actions from the field (#601)", async ({
  page,
}) => {
  await signInAsDev(page)
  const word = madeUpWord()
  await chatSaying(page, `Keyboard ${word} actions`)
  await findWords(page, word)
  await page.keyboard.press("Shift+F10")
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible()
  await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("menuitem", { name: "Rename" })).toHaveCount(0)
  await expect(dialog(page)).toBeVisible()
})

test("a result's … renames its chat in the field's place, and deletes it", async ({
  page,
}) => {
  await signInAsDev(page)
  const word = madeUpWord()
  const path = await chatSaying(page, `Rename ${word} from Search`)
  await findWords(page, word)
  const row = messages(page).locator('[data-slot="command-row"]')

  const name = `Found ${madeUpWord()}`
  await row.hover()
  await row.locator("button").click()
  await page.getByRole("menuitem", { name: "Rename" }).click()
  const title = dialog(page).getByRole("textbox", { name: "Chat title" })
  await expect(title).toBeFocused()
  await expect(field(page)).toBeHidden()
  await title.fill(name)
  await page.keyboard.press("Enter")
  await expect(field(page)).toBeFocused()
  await expect(messages(page).getByRole("option")).toContainText(name)
  await expect(
    page.getByRole("navigation", { name: "Chats" }).getByRole("link", { name })
  ).toBeVisible()

  await row.hover()
  await row.locator("button").click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await expect(messages(page)).toHaveCount(0)
  await expect(field(page)).toBeFocused()
  await expect(dialog(page)).toBeVisible()
  await closeDeleteToast(page)
  // The open chat went, so the page went to a new one.
  await expect(page).not.toHaveURL(new RegExp(`${path}$`))
})

test("a result's Open in new tab leaves Search open", async ({ page }) => {
  await signInAsDev(page)
  await page.keyboard.press("ControlOrMeta+k")
  await field(page).fill("seeded kept")
  const row = dialog(page).locator('[data-slot="command-row"]')
  await row.hover()
  await row.locator("button").click()
  const [tab] = await Promise.all([
    page.context().waitForEvent("page"),
    page.getByRole("menuitem", { name: "Open in new tab" }).click(),
  ])
  await expect(tab).toHaveURL(/\/c\/00000000-0000-4000-8000-000000000006$/)
  await expect(dialog(page)).toBeVisible()
  await expect(page).not.toHaveURL(/\/c\/00000000-0000-4000-8000-000000000006$/)
})

test.describe("on a touch phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  test("Search is a whole screen: the visible height, no page dim behind it", async ({
    page,
  }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Search" }).tap()
    const sheet = page.locator('[data-slot="dialog-content"]')
    await tapInSheet(sheet, field(page))
    const viewport = page.viewportSize()
    if (viewport === null) throw new Error("No viewport")
    const box = () => sheet.evaluate((el) => el.getBoundingClientRect())
    expect(await box()).toMatchObject({
      top: 0,
      height: viewport.height,
      width: viewport.width,
    })
    // Nothing shows behind it, so nothing dims: the sheet's backdrop is clear.
    expect(
      await sheet.evaluate(
        (el) => getComputedStyle(el, "::backdrop").backgroundColor
      )
    ).toMatch(/rgba\(0, 0, 0, 0\)|transparent/)
    // It follows ui-sdk's --available-height (which shrinks as the
    // keyboard rises), not the viewport.
    // (An !important rule, since ui-sdk rewrites its own inline value.)
    await page.addStyleTag({
      content:
        '[data-slot="dialog-content"] { --available-height: 600px !important }',
    })
    await expect.poll(async () => (await box()).height).toBeCloseTo(600, 0)
  })

  // #545: after turning the phone, iOS reported a visual viewport 474px too short with no keyboard up, and Search shrank to 240px.
  test("Search keeps the screen when iOS reports a visual viewport no keyboard could make", async ({
    page,
  }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Search" }).tap()
    const sheet = page.locator('[data-slot="dialog-content"]')
    await tapInSheet(sheet, field(page))
    await expectFillsScreen(sheet)
    const height = () =>
      sheet.evaluate((el) => el.getBoundingClientRect().height)
    await fakeKeyboard(page, 500)
    await expect.poll(height).toBeLessThan(550)
    await fakeKeyboard(page, 240)
    await expectFillsScreen(sheet)
    await closeKeyboard(page)
    await expectFillsScreen(sheet)
  })

  test("a clear button shows only with text, empties the field and keeps focus", async ({
    page,
  }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Search" }).tap()
    const sheet = page.locator('[data-slot="dialog-content"]')
    await tapInSheet(sheet, field(page))
    const clear = sheet.getByRole("button", { name: "Clear text" })
    await expect(clear).toHaveCount(0)
    await field(page).fill("seeded")
    await clear.tap()
    await expect(field(page)).toHaveValue("")
    await expect(field(page)).toBeFocused()
    await expect(clear).toHaveCount(0)
  })

  test("the sheet's X closes it and hands focus back", async ({ page }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Search" }).tap()
    const sheet = page.locator('[data-slot="dialog-content"]')
    await expect(sheet).toBeVisible()
    // The drawer closes as Search opens, so closing Search shows the chat.
    await expect(drawer).toHaveCount(0)
    await sheet.getByRole("button", { name: "Close" }).tap()
    await expect(sheet).toBeHidden()
    await expect(
      page.getByRole("button", { name: "Open sidebar" })
    ).toBeFocused()
  })

  test("the drawer's Search opens a sheet over it, and the header has none", async ({
    page,
  }) => {
    await signInAsDev(page)
    await expect(page.getByRole("button", { name: "Search" })).toHaveCount(0)
    const drawer = await openDrawer(page)
    await drawer.getByRole("button", { name: "Search" }).tap()
    await expect(page.locator('[data-slot="dialog-content"]')).toHaveAttribute(
      "data-presentation",
      "sheet"
    )
    await tapInSheet(page.locator('[data-slot="dialog-content"]'), field(page))
    await field(page).fill("seeded kept")
    await dialog(page).getByRole("option", { name: "Seeded kept title" }).tap()
    await expect(page).toHaveURL(/\/c\/00000000-0000-4000-8000-000000000006$/)
    // No room for a preview beside the list.
    await (await openDrawer(page)).getByRole("button", { name: "Search" }).tap()
    await expect(dialog(page).getByRole("option").first()).toBeVisible()
    await expect(
      dialog(page).getByRole("region", { name: "Preview" })
    ).toBeHidden()
    await page.keyboard.press("Escape")

    // Search closes the drawer as it opens: closing Search leaves the chat,
    // and picking a chat shows it.
    await (await openDrawer(page)).getByRole("button", { name: "Search" }).tap()
    await expect(dialog(page)).toBeVisible()
    await expect(drawer).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(dialog(page)).toHaveCount(0)

    await (await openDrawer(page)).getByRole("button", { name: "Search" }).tap()
    await tapInSheet(page.locator('[data-slot="dialog-content"]'), field(page))
    await field(page).fill("seeded pinned")
    await dialog(page).getByRole("option", { name: "Seeded pinned" }).tap()
    await expect(page).toHaveURL(/\/c\/00000000-0000-4000-8000-000000000005$/)
    await expect(dialog(page)).toHaveCount(0)
  })
})

// ui-sdk's agent bridge (window.agent, test builds): an agent finds the
// search icon by name, opens Search, searches and runs a chat, which
// opens it. It finds each by query, not in the snapshot: the snapshot
// lists only the first 100 components, and Dev's list grows with every
// chat the other tests make, which pushed Search's field past it.
test("an agent can search and open a chat", async ({ page }) => {
  await signInAsDev(page)
  /** The ref of the on-page component labelled `label`, or "" if none. */
  const refOf = (label: string) =>
    page.evaluate(async (wanted) => {
      const found = await window.agent.query({ text: wanted })
      const match =
        "error" in found
          ? undefined
          : found.find(
              (entry) => entry.label === wanted && entry.offPage !== true
            )
      return match?.ref ?? ""
    }, label)
  const opened = await page.evaluate(
    (ref) => window.agent.act({ steps: [{ ref, action: "press", args: [] }] }),
    await refOf("Search")
  )
  // The list's code loads as Search opens.
  await expect.poll(() => refOf("Search chats and actions")).not.toBe("")
  const search = await refOf("Search chats and actions")
  const searched = await page.evaluate(
    (ref) =>
      window.agent.act({
        steps: [
          { ref, action: "setQuery", args: ["kept title"] },
          { ref, action: "run", args: [] },
        ],
      }),
    search
  )
  expect(opened.ok).toBe(true)
  expect(searched.ok, searched.error?.message).toBe(true)
  await expect(page).toHaveURL(/\/c\/00000000-0000-4000-8000-000000000006$/)
  await expect(dialog(page)).toHaveCount(0)
})

// The palette's other actions (search-chats.tsx's ACTIONS), found by
// typing and run with Enter, each closing Search.
test.describe("actions", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  async function run(page: Page, typed: string, name: string) {
    await page.keyboard.press("ControlOrMeta+k")
    await field(page).fill(typed)
    const action = dialog(page).getByRole("option", { name, exact: true })
    await expect(action).toBeVisible()
    await expect(dialog(page).getByRole("option").first()).toHaveText(
      new RegExp(`^${name}`)
    )
    await page.keyboard.press("Enter")
    await expect(dialog(page)).toHaveCount(0)
  }

  test("Change theme flips light and dark, and Sign out lands on /sign-in", async ({
    page,
  }) => {
    await signInAsDev(page)
    const html = page.locator("html")
    const before = await html.getAttribute("data-color-scheme")
    await run(page, "theme", "Change theme")
    await expect(html).not.toHaveAttribute("data-color-scheme", before ?? "")

    // Sign out ends the session and lands on sign-in.
    await run(page, "sign out", "Sign out")
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test("Open settings opens Settings", async ({ page }) => {
    await signInAsDev(page)
    await run(page, "settings", "Open settings")
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible()
  })

  test("Show usage opens Settings scrolled to Usage", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signInAsDev(page)
    await run(page, "usage", "Show usage")
    const settings = page.getByRole("dialog", { name: "Settings" })
    await expect(settings).toBeVisible()
    const title = (name: string) =>
      settings.getByRole("heading", { name, exact: true })
    await expect(title("Usage")).toBeInViewport()
    await expect(title("Account")).not.toBeInViewport()
  })

  test("Toggle sidebar collapses the rail and back", async ({ page }) => {
    await signInAsDev(page)
    await expect(sidebar(page)).not.toHaveAttribute("data-collapsible")
    await run(page, "toggle", "Toggle sidebar")
    await expect(sidebar(page)).toHaveAttribute("data-collapsible", "icon")
    await run(page, "toggle", "Toggle sidebar")
    await expect(sidebar(page)).not.toHaveAttribute("data-collapsible")
  })

  test("a phone's palette has no Toggle sidebar", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await signInAsDev(page)
    await page.keyboard.press("ControlOrMeta+k")
    await expect(
      dialog(page).getByRole("option", { name: "Change theme" })
    ).toBeVisible()
    await expect(
      dialog(page).getByRole("option", { name: "Toggle sidebar" })
    ).toHaveCount(0)
  })
})

// Letters typed before the field takes focus (on a first open, while Search's code loads) belong in the field, not on the page.
test.describe("typing at once", () => {
  /** Holds Search's lazy chunk until the returned function is called. */
  async function holdSearchCode(page: Page) {
    let release = () => {}
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route("**/assets/search-chats-*.js", async (route) => {
      await released
      await route.continue()
    })
    return release
  }

  test("⌘K keeps every letter typed while Search loads", async ({ page }) => {
    const release = await holdSearchCode(page)
    await signInAsDev(page)
    await page.keyboard.press("ControlOrMeta+k")
    await page.keyboard.type("seed")
    await expect(field(page)).toHaveCount(0)
    release()
    await expect(field(page)).toBeFocused()
    await expect(field(page)).toHaveValue("seed")
  })

  test.describe("on a phone", () => {
    test.use({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })

    test("keeps every letter typed while Search loads", async ({ page }) => {
      const release = await holdSearchCode(page)
      await signInAsDev(page)
      const drawer = await openDrawer(page)
      await drawer.getByRole("button", { name: "Search" }).tap()
      await page.keyboard.type("seed")
      await expect(field(page)).toHaveCount(0)
      release()
      await expect(field(page)).toHaveValue("seed")
      // Nor does the sheet settling afterwards empty it.
      await settled(page)
      await expect(field(page)).toHaveValue("seed")
    })

    test("keeps every letter typed right after reopening", async ({ page }) => {
      await signInAsDev(page)
      await (
        await openDrawer(page)
      )
        .getByRole("button", { name: "Search" })
        .tap()
      await expect(field(page)).toBeFocused()
      await page.keyboard.press("Escape")
      await expect(dialog(page)).toHaveCount(0)
      await (
        await openDrawer(page)
      )
        .getByRole("button", { name: "Search" })
        .tap()
      await page.keyboard.type("seed")
      await expect(field(page)).toHaveValue("seed")
      await settled(page)
      await expect(field(page)).toHaveValue("seed")
    })
  })
})

// Back (an iPhone's edge swipe) closes an open dialog instead of leaving the page behind it (#578).
test.describe("Back with a dialog open", () => {
  test("closes Search and stays in the chat; Escape leaves history as it was", async ({
    page,
  }) => {
    await signInAsDev(page)
    const path = await chatSaying(page, "Back closes search")
    await hydrated(page)
    await page.keyboard.press("ControlOrMeta+k")
    await expect(dialog(page)).toBeVisible()
    await page.goBack()
    await expect(dialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(new RegExp(`${path}$`))

    // Closed with Escape, the entry it added goes again: one Back leaves the chat.
    await page.keyboard.press("ControlOrMeta+k")
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(dialog(page)).toHaveCount(0)
    await overlaysGone(page)
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await page.goBack()
    await expect(page).not.toHaveURL(new RegExp(`${path}$`))
  })

  test("a pick replaces the entry, so one Back returns", async ({ page }) => {
    await signInAsDev(page)
    const word = madeUpWord()
    const path = await chatSaying(page, `Pick ${word}`)
    await page.goto("/")
    await hydrated(page)
    await findWords(page, word)
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
  })

  test("closes Settings", async ({ page }) => {
    await signInAsDev(page)
    await hydrated(page)
    await sidebar(page)
      .getByRole("button", { name: "Dev", exact: true })
      .click()
    const settings = page.getByRole("dialog", { name: "Settings" })
    await expect(settings).toBeVisible()
    await page.goBack()
    await expect(settings).toHaveCount(0)
    await expect(page).toHaveURL(/\/$/)
  })
})
