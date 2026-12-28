import { readFileSync } from "node:fs"

import type { Page } from "@playwright/test"

import {
  deleteChatAt,
  expect,
  openFiles,
  overlaysGone,
  filesDialog,
  viewerOf,
  pick,
  questions,
  replies,
  send,
  signInAsDev,
  test,
  unique,
} from "./session"

// Files (src/components/library/library-files.tsx), opened alone from the sidebar's "Files" row in the dialog shell
// Search uses: lists every file attached in any chat, newest first: images as a grid under "Images", documents as a list under "Documents". An image opens full screen, paging through the rest; a
// document opens in a reader; either, and each file's ⋯, downloads it or
// opens the chat it came from. A deleted chat's files leave at once, and
// Undo brings them back; an edit that takes a file out takes it out of the Library.
// Tabs and a name search narrow it; there is no view or order to pick. An old /library?tab=&q= link opens
// Files with them.

const SMALL = "e2e/fixtures/small.jpg" // 400 × 300
const NOTES = "e2e/fixtures/notes.pdf"

const library = filesDialog
/** The Library's files, each a list item: the file, then its ⋯. */
const files = (page: Page) => library(page).getByRole("listitem")
const row = (page: Page, name: string) =>
  files(page).filter({ hasText: name }).getByRole("button").first()

/** Sends a question with a photo and a PDF named after `tag`, once both
 *  are ready, and waits for the reply. Their names. */
async function sendFiles(page: Page, tag: string) {
  const photo = `Canyon-${tag}.jpg`
  const notes = `Notes-${tag}.pdf`
  await pick(page, [
    { name: photo, mimeType: "image/jpeg", buffer: readFileSync(SMALL) },
    { name: notes, mimeType: "application/pdf", buffer: readFileSync(NOTES) },
  ])
  const attached = page.getByRole("list", { name: "Attached files" })
  await expect(attached.locator("img")).toHaveCount(1)
  await expect(attached.locator("[data-slot=attachment]")).toContainText("PDF")
  await page
    .getByRole("textbox", { name: "Message" })
    .fill(unique("Here are the files"))
  await page.keyboard.press("Enter")
  await expect(replies(page)).toHaveText([/Done\.$/])
  return { photo, notes }
}

const openLibrary = openFiles

test.use({ viewport: { width: 1440, height: 900 } })

test("lists a question's images and documents; a document opens in the reader, ⋯ opens its chat", async ({
  page,
}) => {
  await signInAsDev(page)
  const { photo, notes } = await sendFiles(page, unique("a").slice(2))
  const chat = page.url()
  await page.goto("/")

  await openLibrary(page)
  const documents = library(page).getByRole("region", { name: "Documents" })
  await expect(
    documents.getByRole("listitem").filter({ hasText: notes })
  ).toContainText("PDF")
  const image = row(page, photo).locator("img")
  await expect(image).toHaveAttribute("src", /\/files\//)
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  // ui-sdk's agent test: an agent finds Files and its rows by name.
  // ui-sdk's agent test: an agent finds Files and its rows by name. The
  // snapshot lists only the first 100 components, and the sidebar's chats
  // can fill them, so ask by text.
  const found = await page.evaluate(
    async ([name]) => ({
      field: await window.agent.query({ text: "Search files" }),
      row: await window.agent.query({ text: name }),
    }),
    [notes]
  )
  expect(JSON.stringify(found.field)).toContain("Search files")
  expect(JSON.stringify(found.row)).toContain(notes)

  await row(page, notes).click()
  const reader = page.getByRole("dialog", { name: notes })
  await expect(reader).toContainText("Zion trip notes")
  await reader.getByRole("button", { name: "Close" }).click()
  await expect(reader).toHaveCount(0)

  await files(page)
    .filter({ hasText: photo })
    .getByRole("button", { name: `Actions for ${photo}` })
    .click()
  await page.getByRole("menuitem", { name: "Open chat" }).click()
  await expect(page).toHaveURL(new RegExp(`^${chat}\\?m=`))
  await expect(library(page)).toHaveCount(0)
})

test("an image opens full screen, pages through the others, downloads and opens its chat", async ({
  page,
}) => {
  await signInAsDev(page)
  const tag = unique("v").slice(2)
  const [first, second] = [`Arch-${tag}.jpg`, `Bridge-${tag}.jpg`]
  // A third image the search leaves out, so the count below holds only
  // once the searched list is in: before it, a list of just these two
  // passes at once, and the search then starts the list over, closing
  // the viewer the test just opened.
  await pick(page, [
    { name: first, mimeType: "image/jpeg", buffer: readFileSync(SMALL) },
    { name: second, mimeType: "image/jpeg", buffer: readFileSync(SMALL) },
    { name: "Canyon.jpg", mimeType: "image/jpeg", buffer: readFileSync(SMALL) },
  ])
  await expect(
    page.getByRole("list", { name: "Attached files" }).locator("img")
  ).toHaveCount(3)
  await page.getByRole("textbox", { name: "Message" }).fill(unique("Two"))
  await page.keyboard.press("Enter")
  await expect(replies(page)).toHaveText([/Done\.$/])
  const chat = page.url()
  await page.goto("/")

  await openLibrary(page)
  await page.getByRole("searchbox", { name: "Search files" }).fill(tag)
  await expect(files(page)).toHaveCount(2)
  // Newest first: the second image was attached last.
  await row(page, second).click()
  const viewer = viewerOf(page)
  await expect(viewer).toContainText(`${second} · 1 / 2`)
  await expect(viewer.getByRole("img", { name: second })).toBeVisible()
  await page.keyboard.press("ArrowRight")
  await expect(viewer).toContainText(`${first} · 2 / 2`)
  await viewer.getByRole("button", { name: "Previous image" }).click()
  await expect(viewer).toContainText(`${second} · 1 / 2`)
  await viewer.getByRole("button", { name: "Next image" }).click()
  await expect(viewer).toContainText(`${first} · 2 / 2`)
  // A swipe or trackpad scrolls the viewport natively and the carousel follows it to the next image.
  const viewport = viewer.locator("[data-slot=carousel-viewport]")
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollLeft - el.clientWidth))
    .toBe(0)
  await viewport.evaluate((el) => el.scrollBy({ left: -el.clientWidth }))
  await expect(viewer).toContainText(`${second} · 1 / 2`)
  // An agent step pages too.
  const paged = await page.evaluate(() =>
    window.agent.act({
      steps: [{ ref: "Next image", action: "press", args: [] }],
    })
  )
  expect(paged.ok).toBe(true)
  await expect(viewer).toContainText(`${first} · 2 / 2`)

  const download = page.waitForEvent("download")
  await viewer.getByRole("link", { name: "Download" }).click()
  expect((await download).suggestedFilename()).toBe(first)

  await viewer.getByRole("link", { name: "Open chat" }).click()
  await expect(page).toHaveURL(new RegExp(`^${chat}\\?m=`))
  await expect(library(page)).toHaveCount(0)
})

test("an edit that takes a file out takes it out of the Library", async ({
  page,
}) => {
  await signInAsDev(page)
  const { photo, notes } = await sendFiles(page, unique("e").slice(2))
  await questions(page).first().hover()
  await page
    .getByRole("toolbar", { name: "Question actions" })
    .getByRole("button", { name: "Edit message" })
    .click()
  await page.getByRole("button", { name: `Remove ${photo}` }).click()
  await page.getByRole("button", { name: "Save" }).click()
  await expect(replies(page)).toHaveText([/Done\.$/])
  await expect(page.getByRole("button", { name: /^View / })).toHaveCount(0)

  await openLibrary(page)
  await expect(row(page, notes)).toBeVisible()
  await expect(row(page, photo)).toHaveCount(0)
})

test("tabs and a name search narrow the list", async ({ page }) => {
  await signInAsDev(page)
  const tag = unique("x").slice(2)
  const { photo, notes } = await sendFiles(page, tag)
  await openLibrary(page)

  const tabs = page.getByRole("tablist", { name: "Show" })
  await tabs.getByRole("tab", { name: "Images" }).click()
  await expect(row(page, photo)).toBeVisible()
  await expect(row(page, notes)).toHaveCount(0)
  await tabs.getByRole("tab", { name: "Documents" }).click()
  await expect(row(page, notes)).toBeVisible()
  await expect(row(page, photo)).toHaveCount(0)
  await tabs.getByRole("tab", { name: "All" }).click()

  const search = page.getByRole("searchbox", { name: "Search files" })
  await search.fill(`notes-${tag}`.toUpperCase())
  await expect(files(page)).toHaveCount(1)
  await expect(row(page, notes)).toBeVisible()
  await search.fill(`nothing-${tag}`)
  await expect(library(page)).toContainText("No file name holds")
  await search.fill(tag)
  await expect(files(page)).toHaveCount(2)
})

test("images are a grid and documents a list, under their labels, with no view or order to pick", async ({
  page,
}) => {
  await signInAsDev(page)
  const { photo, notes } = await sendFiles(page, unique("g").slice(2))
  await openLibrary(page)

  const images = library(page).getByRole("region", { name: "Images" })
  const documents = library(page).getByRole("region", { name: "Documents" })
  await expect(images.getByRole("heading", { name: "Images" })).toBeVisible()
  await expect(
    documents.getByRole("heading", { name: "Documents" })
  ).toBeVisible()
  const square = await row(page, photo).boundingBox()
  expect(Math.abs((square?.width ?? 0) - (square?.height ?? 1))).toBeLessThan(2)
  const line = await row(page, notes).boundingBox()
  expect(line?.width).toBeGreaterThan((line?.height ?? 0) * 4)
  await expect(row(page, notes)).toContainText("PDF")
  await expect(page.getByRole("group", { name: "View" })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "View options" })).toHaveCount(
    0
  )
})

test("Documents finds a text file by a part of its name; reopening Search starts fresh", async ({
  page,
}) => {
  await signInAsDev(page)
  const tag = unique("m").slice(2)
  const list = `PackingList-${tag}.md`
  await pick(page, [
    {
      name: list,
      mimeType: "text/markdown",
      buffer: Buffer.from("# Packing\n\n- Water"),
    },
  ])
  await expect(
    page
      .getByRole("list", { name: "Attached files" })
      .locator("[data-slot=attachment]")
  ).toContainText("Text")
  await page.getByRole("textbox", { name: "Message" }).fill(unique("List"))
  await page.keyboard.press("Enter")
  await expect(replies(page)).toHaveText([/Done\.$/])

  await openLibrary(page)
  await page
    .getByRole("tablist", { name: "Show" })
    .getByRole("tab", { name: "Documents" })
    .click()
  const search = page.getByRole("searchbox", { name: "Search files" })
  await search.fill(`list-${tag}`)
  await expect(files(page)).toHaveCount(1)
  await expect(row(page, list)).toContainText("Text")

  // Files opens with no name again. Back's entry for the closed dialog goes first.
  await page.keyboard.press("Escape")
  await overlaysGone(page)
  await openFiles(page)
  await expect(search).toHaveValue("")
})

test("the Files row opens Files and lights while it is open, and an old /library link opens it on its tab and name", async ({
  page,
}) => {
  await signInAsDev(page)
  const row = page
    .getByRole("button", { name: "Files", exact: true })
    .and(page.locator(":visible"))
  await expect(row).not.toHaveAttribute("aria-current", "true")
  await openFiles(page)
  await expect(row).toHaveAttribute("aria-current", "true")
  await expect(library(page).getByRole("tab", { name: "All" })).toBeVisible()
  await page.keyboard.press("Escape")
  await overlaysGone(page)
  await expect(row).not.toHaveAttribute("aria-current", "true")

  // Nothing holds this name: the empty Files state, on the tab and name the link carries.
  await page.goto("/library?tab=images&q=zzz-no-such-file")
  await expect(page).toHaveURL(/\/(\?data=.*)?$/)
  await expect(
    library(page).getByRole("tab", { name: "Images" })
  ).toHaveAttribute("aria-selected", "true")
  await expect(
    library(page).getByRole("searchbox", { name: "Search files" })
  ).toHaveValue("zzz-no-such-file")
  await expect(library(page)).toContainText("No file name holds")
})

// ?data=empty is the dev preview of an account with nothing: one plain sentence, and no tools to use.
test("Files with no files is one sentence", async ({ page }) => {
  await signInAsDev(page)
  await page.goto("/?data=empty")
  const dialog = await openLibrary(page)
  await expect(dialog).toContainText("Files you attach in a chat show up here.")
  await expect(dialog.getByRole("tablist", { name: "Show" })).toHaveCount(0)
  await expect(
    dialog.getByRole("searchbox", { name: "Search files" })
  ).toHaveCount(0)
})

// A phone turned sideways has a centered dialog only 390pt tall: Search fills most of it, so the list has room (seen in Safari: about 120pt).
test.describe("a phone turned sideways", () => {
  test("Files has room for its list", async ({ page }) => {
    await signInAsDev(page)
    await sendFiles(page, unique("l").slice(2))
    await page.setViewportSize({ width: 844, height: 390 })
    const dialog = await openLibrary(page)
    await expect(files(page).first()).toBeVisible()
    const list = await dialog.getByRole("tabpanel").boundingBox()
    expect(list?.height).toBeGreaterThan(220)
  })
})

// In the installed iPhone app Download opens the share sheet, and its ⋯ menu closes with the tap.
test("a file's ⋯ menu closes after Download in the installed app", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true })
    navigator.canShare = () => true
    navigator.share = () => new Promise(() => undefined)
  })
  await signInAsDev(page)
  const { photo } = await sendFiles(page, unique("s").slice(2))
  await page.goto("/")
  await openLibrary(page)
  await files(page)
    .filter({ hasText: photo })
    .getByRole("button", { name: `Actions for ${photo}` })
    .click()
  const menu = page.getByRole("menu")
  await expect(menu).toBeVisible()
  await menu.getByRole("menuitem", { name: "Download" }).click()
  await expect(menu).toHaveCount(0)
})

test("a deleted chat's files leave the Library at once, and Undo brings them back", async ({
  page,
}) => {
  await signInAsDev(page)
  const { notes } = await sendFiles(page, unique("d").slice(2))
  const path = new URL(page.url()).pathname

  // Search covers the chat list, so each check opens Files and closes it again.
  const inFiles = async (check: () => Promise<void>) => {
    await openLibrary(page)
    await check()
    await page.keyboard.press("Escape")
    await expect(library(page)).toBeHidden()
  }
  await inFiles(() => expect(row(page, notes)).toContainText("PDF"))

  const remove = () => deleteChatAt(page, path)
  await remove()
  await inFiles(() => expect(row(page, notes)).toHaveCount(0))
  await page.getByRole("button", { name: "Undo" }).click()
  await inFiles(() => expect(row(page, notes)).toBeVisible())

  // Deleted for good, it stays gone after a reload.
  await remove()
  await page.evaluate(() => window.toast.dismiss())
  await expect
    .poll(async () => {
      await page.reload()
      await openLibrary(page)
      const count = await row(page, notes).count()
      await page.keyboard.press("Escape")
      return count
    })
    .toBe(0)
})

// The name box keeps what's typed while the list's request is out (it once went blank on each round trip and dropped letters typed meanwhile).
test("the name search keeps its letters while the list loads", async ({
  page,
}) => {
  await signInAsDev(page)
  await page.goto("/")
  await openLibrary(page)
  await page.route("**/_serverFn/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  const search = library(page).getByRole("searchbox", { name: "Search files" })
  await search.focus()
  const asked = page.waitForRequest("**/_serverFn/**")
  await page.keyboard.type("ab", { delay: 50 })
  // Past the typing pause the request is out (held): the box still says ab, and more letters land.
  await asked
  await expect(search).toHaveValue("ab")
  await page.keyboard.type("cd", { delay: 50 })
  await expect(search).toHaveValue("abcd")
  await page.unroute("**/_serverFn/**")
})

// Back closes the viewer first, then Search (#578).
test("Back closes an open image, then Search", async ({ page }) => {
  await signInAsDev(page)
  const { photo } = await sendFiles(page, unique("b").slice(2))
  const chat = page.url()
  await openLibrary(page)
  await row(page, photo).click()
  await expect(viewerOf(page)).toBeVisible()
  await page.goBack()
  await expect(viewerOf(page)).toHaveCount(0)
  await expect(library(page)).toBeVisible()
  await page.goBack()
  await expect(library(page)).toHaveCount(0)
  await expect(page).toHaveURL(chat)
})

// Open chat goes to the message that holds the file (#631), even in a long chat whose older turns are not drawn at first.
test("Open chat from a file lands on the message that holds it", async ({
  page,
}) => {
  test.setTimeout(120_000)
  await signInAsDev(page)
  const { photo } = await sendFiles(page, unique("m").slice(2))
  const chat = page.url()
  for (let i = 1; i <= 6; i++) {
    await send(page, `Later ${i} ${"lorem ipsum dolor sit amet ".repeat(12)}`)
    await expect(replies(page)).toHaveCount(i + 1)
    await expect(page.getByRole("button", { name: "Send" })).toBeVisible()
  }
  await page.goto("/")
  await openLibrary(page)
  await files(page)
    .filter({ hasText: photo })
    .getByRole("button", { name: `Actions for ${photo}` })
    .click()
  await page.getByRole("menuitem", { name: "Open chat" }).click()
  await expect(page).toHaveURL(new RegExp(`^${chat}\\?m=`))
  await expect(questions(page).first()).toBeInViewport()
  await expect(questions(page).last()).not.toBeInViewport()
})
