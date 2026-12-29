import { readFileSync } from "node:fs"

import type { Page } from "@playwright/test"

import {
  closeKeyboard,
  expect,
  expectClearOf,
  expectFillsScreen,
  fakeKeyboard,
  overlaysGone,
  pick,
  pickModel,
  questions,
  replies,
  send,
  settled,
  sidebar,
  signInAsDev,
  test,
  unique,
} from "./session"

// Attaching files to a question (src/components/chat/attachments.tsx) on
// the mock model, which says how many images reached it and which
// documents it read: + opens a menu whose row opens the picker, paste and
// a drop anywhere add files too, the rules turn some away with a toast,
// and the question shows its images, each opening full size, and its
// documents as chips, after a reload too.

const WIDE = "e2e/fixtures/wide.png" // 2400 × 1200
const SMALL = "e2e/fixtures/small.jpg" // 400 × 300
const NOTES = "e2e/fixtures/notes.pdf" // one page: "Zion trip notes"
const SCAN = "e2e/fixtures/scan.pdf" // a page with no text, like a scan

const tiles = (page: Page) =>
  page.getByRole("list", { name: "Attached files" }).locator("img")

/** A 200 × 100 PNG made in the page, as a DataTransfer, for paste and
 *  drop. */
const pngTransfer = (page: Page) =>
  page.evaluateHandle(async () => {
    const canvas = document.createElement("canvas")
    canvas.width = 200
    canvas.height = 100
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/png")
    )
    const transfer = new DataTransfer()
    if (blob)
      transfer.items.add(new File([blob], "pasted.png", { type: "image/png" }))
    return transfer
  })

test("picked images reach the model, shrunk, and stay with the question", async ({
  page,
}) => {
  await signInAsDev(page)
  await pick(page, [WIDE, SMALL])
  await expect(tiles(page)).toHaveCount(2)

  const message = page.getByRole("textbox", { name: "Message" })
  await message.fill(unique("What's in these?"))
  await page.keyboard.press("Enter")

  await expect(replies(page)).toHaveText([/Saw 2 images\..*Done\.$/])
  const images = page.getByRole("button", { name: /^View / })
  await expect(images).toHaveCount(2)
  // The wide one went at 1600 on its long side, as JPEG.
  const sent = images.first().locator("img")
  await expect(sent).toHaveAttribute("src", /^data:image\/jpeg;/)
  expect(
    await sent.evaluate((img: HTMLImageElement) => [
      img.naturalWidth,
      img.naturalHeight,
    ])
  ).toEqual([1600, 800])

  await images.first().click()
  const viewer = page.getByRole("dialog", { name: "wide.png" })
  await expect(viewer.getByRole("img", { name: "wide.png" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(viewer).toHaveCount(0)
  await overlaysGone(page)

  await page.reload()
  await expect(page.getByRole("button", { name: /^View / })).toHaveCount(2)
  await expect(sidebar(page)).toBeVisible()

  const other = await page.context().newPage()
  await other.goto(page.url())
  await expect(other.getByRole("button", { name: /^View / })).toHaveCount(2)
})

test("an image alone sends from a new chat", async ({ page }) => {
  await signInAsDev(page)
  await pick(page, [SMALL])
  await expect(tiles(page)).toHaveCount(1)
  await page.getByRole("button", { name: "Send" }).click()

  await expect(page).toHaveURL(/\/c\//)
  await expect(replies(page)).toHaveText([/Saw 1 image\..*Done\.$/])
  await expect(
    page.getByRole("button", { name: "View small.jpg" })
  ).toBeVisible()
  // No words, so no bubble.
  await expect(questions(page)).toHaveCount(0)
})

test("pasted and dropped images attach, and ✕ takes one out", async ({
  page,
}) => {
  await signInAsDev(page)
  const message = page.getByRole("textbox", { name: "Message" })
  await message.evaluate(
    (field, clipboardData) =>
      field.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData, bubbles: true })
      ),
    await pngTransfer(page)
  )
  await expect(tiles(page)).toHaveCount(1)

  const dropped = await pngTransfer(page)
  // Idle, the overlay is out of the accessibility tree, not just transparent.
  await expect(page.getByText("Drop to attach")).toBeHidden()
  await page.dispatchEvent("body", "dragenter", { dataTransfer: dropped })
  await expect(page.getByText("Drop to attach")).toBeVisible()
  await page.dispatchEvent("body", "dragover", { dataTransfer: dropped })
  await page.dispatchEvent("body", "drop", { dataTransfer: dropped })
  await expect(tiles(page)).toHaveCount(2)

  await page.getByRole("button", { name: "Remove pasted.png" }).first().click()
  await expect(tiles(page)).toHaveCount(1)
  // The list is one Tab stop, and Delete takes out the focused file.
  await page.getByRole("list", { name: "Attached files" }).focus()
  await page.keyboard.press("Delete")
  await expect(tiles(page)).toHaveCount(0)
})

test("files the rules turn away never attach, and a toast says why", async ({
  page,
}) => {
  await signInAsDev(page)
  await pick(page, [SMALL, SMALL, SMALL, SMALL, WIDE])
  await expect(tiles(page)).toHaveCount(4)
  await expect(page.getByText("Up to 4 files a message")).toBeVisible()

  await page.getByRole("button", { name: "Remove small.jpg" }).first().click()
  await expect(tiles(page)).toHaveCount(3)
  // Too big, not an image, and a HEIC Chromium can't decode.
  await pick(page, [
    {
      name: "huge.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(11_000_000),
    },
    {
      name: "notes.zip",
      mimeType: "application/zip",
      buffer: Buffer.from("x"),
    },
    { name: "photo.heic", mimeType: "image/heic", buffer: Buffer.from("x") },
  ])
  // In the toasts: ui-sdk's announcer repeats their words for screen
  // readers, sometimes two at once, which would match too.
  const toasts = page.getByRole("region", { name: "Notifications" })
  await expect(
    toasts.getByText("huge.png: Files can be up to 10 MB")
  ).toBeVisible()
  await expect(
    toasts.getByText(
      "notes.zip: Only images, PDFs and text files can be attached"
    )
  ).toBeVisible()
  await expect(
    toasts.getByText("Can't read HEIC in this browser")
  ).toBeVisible()
  await expect(tiles(page)).toHaveCount(3)
})

test("a model that can't see images holds Send, and one tap switches", async ({
  page,
}) => {
  await signInAsDev(page)
  await pickModel(page, "Ultra")
  await pick(page, [SMALL])
  await expect(tiles(page)).toHaveCount(1)
  const send = page.getByRole("button", { name: "Send" })
  await expect(
    page.getByRole("status").filter({ hasText: "Ultra can't see images" })
  ).toHaveCount(1)
  await expect(send).toBeDisabled()

  // Taking the image out also lets it send, on the model chosen.
  await pickModel(page, "Lightning")
  await expect(
    page.getByRole("status").filter({ hasText: "Lightning can't see images" })
  ).toHaveCount(1)
  await expect(send).toBeDisabled()
  await page.getByRole("button", { name: "Remove small.jpg" }).click()
  await page.getByRole("textbox", { name: "Message" }).fill("Just words")
  await expect(send).toBeEnabled()
  await expect(page.getByRole("combobox", { name: "Model" })).toContainText(
    "Lightning"
  )

  // An agent finds Switch to Super by name, and the image goes to Super.
  await pickModel(page, "Ultra")
  await pick(page, [SMALL])
  await expect(
    page.getByRole("status").filter({ hasText: "Ultra can't see images" })
  ).toHaveCount(1)
  const switched = await page.evaluate(async () => {
    const { agent } = window
    const found = await agent.query({ text: "Switch to Super" })
    const ref =
      "error" in found
        ? ""
        : (found.find((entry) => entry.label === "Switch to Super")?.ref ?? "")
    const done = await agent.act({
      steps: [{ ref, action: "press", args: [] }],
    })
    return done.ok
  })
  expect(switched).toBe(true)
  await expect(page.getByRole("combobox", { name: "Model" })).toContainText(
    "Super"
  )
  await expect(page.getByText("can't see images")).toHaveCount(0)
  await expect(send).toBeEnabled()
  await send.click()
  await expect(replies(page)).toHaveText([/Saw 1 image\..*Done\.$/], {
    timeout: 15_000,
  })
})

test("a chat with images goes on with Ultra, told what each image was", async ({
  page,
}) => {
  await signInAsDev(page)
  await pick(page, [WIDE, SMALL])
  await expect(tiles(page)).toHaveCount(2)
  await page.getByRole("textbox", { name: "Message" }).fill(unique("Look"))
  await page.keyboard.press("Enter")
  await expect(replies(page)).toHaveText([/Saw 2 images\..*Done\.$/])
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible()

  await pickModel(page, "Ultra")
  await send(page, unique("And now?"))
  await expect(replies(page).nth(1)).toHaveText(/Told of 2 images\..*Done\.$/, {
    timeout: 15_000,
  })
  await expect(replies(page).nth(1)).not.toContainText("Saw")
})

// ui-sdk's agent bridge (window.agent, test builds): an agent finds
// Attach by name, takes a file out through the file input, and opens an
// image.
test("an agent can take a file out and view an image", async ({ page }) => {
  await signInAsDev(page)
  // By query, not the snapshot, which lists only the first 100
  // components (e2e/search.spec.ts).
  const press = (label: string) =>
    page.evaluate(async (wanted) => {
      const { agent } = window
      const found = await agent.query({ text: wanted })
      const ref =
        "error" in found
          ? ""
          : (found.find((entry) => entry.label === wanted)?.ref ?? "")
      const done = await agent.act({
        steps: [{ ref, action: "press", args: [] }],
      })
      return done.ok
    }, label)

  await pick(page, [SMALL, WIDE])
  await expect(tiles(page)).toHaveCount(2)
  // The file input offers removeFile, naming a file by its item.
  const removed = await page.evaluate(async () => {
    const { agent } = window
    // A query lists only the items its text matches.
    const found = await agent.query({ text: "wide.png" })
    const input =
      "error" in found
        ? undefined
        : found.find((entry) => entry.label === "Attachments")
    // An item carries its file's name as its label, which the type leaves out.
    const item = input?.items.find(
      (entry) => "label" in entry && entry.label === "wide.png"
    )
    const done = await agent.act({
      steps: [
        { ref: input?.ref ?? "", action: "removeFile", args: [item?.value] },
      ],
    })
    return done.ok
  })
  expect(removed).toBe(true)
  await expect(tiles(page)).toHaveCount(1)
  await page.getByRole("button", { name: "Send" }).click()
  await expect(replies(page)).toHaveText([/Saw 1 image\..*Done\.$/])

  expect(await press("View small.jpg")).toBe(true)
  await expect(page.getByRole("dialog", { name: "small.jpg" })).toBeVisible()
})

/** A fixture as a buffer, to pick it with made-up files. */
const fixture = (path: string, mimeType: string) => ({
  name: path.split("/").pop() ?? path,
  mimeType,
  buffer: readFileSync(path),
})

const chips = (page: Page) =>
  page
    .getByRole("list", { name: "Attached files" })
    .locator("[data-slot=attachment]")

test("a PDF, a text file and a code file reach the model as text, and stay as chips", async ({
  page,
}) => {
  await signInAsDev(page)
  await pick(page, [
    fixture(NOTES, "application/pdf"),
    {
      name: "plan.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("# Plan\n\nHike at dawn."),
    },
    // Some systems type .ts as an MPEG stream: only its extension lets it in.
    {
      name: "main.ts",
      mimeType: "video/mp2t",
      buffer: Buffer.from("export const answer = 42\n"),
    },
  ])
  await expect(chips(page)).toHaveText([
    /notes\.pdf.*PDF/,
    /plan\.md.*Text/,
    /main\.ts.*Text/,
  ])
  await page.getByRole("textbox", { name: "Message" }).fill(unique("Sum up"))
  await page.keyboard.press("Enter")

  await expect(replies(page)).toHaveText(
    [/Read notes\.pdf\. Read plan\.md\. Read main\.ts\. .*Done\.$/],
    { timeout: 15_000 }
  )
  await page.reload()
  await expect(chips(page)).toHaveCount(3)
  await expect(chips(page).last()).toContainText("main.ts")
})

test("a long text file is cut, and any model reads documents", async ({
  page,
}) => {
  await signInAsDev(page)
  // Ultra can't see images, but documents are text.
  await pickModel(page, "Ultra")
  await pick(page, [
    {
      name: "log.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("x".repeat(120_000)),
    },
  ])
  await expect(chips(page)).toHaveText([/log\.txt.*Text/])
  await expect(page.getByText("can't see images")).toHaveCount(0)
  await page.getByRole("button", { name: "Send" }).click()
  await expect(replies(page)).toHaveText(
    [/Read log\.txt \(cut\)\. .*Done\.$/],
    {
      timeout: 15_000,
    }
  )
})

test("a PDF with no text holds Send until it's out; a binary file is turned away", async ({
  page,
}) => {
  await signInAsDev(page)
  await page.getByRole("textbox", { name: "Message" }).fill("Read these")
  await pick(page, [
    fixture(SCAN, "application/pdf"),
    {
      name: "data.txt",
      mimeType: "text/plain",
      buffer: Buffer.from([0x50, 0x00, 0x4b]),
    },
  ])
  await expect(page.getByText("data.txt: Not a text file")).toBeVisible()
  await expect(chips(page)).toHaveText([/scan\.pdf.*No text found/])
  const send = page.getByRole("button", { name: "Send" })
  await expect(send).toBeDisabled()
  await page.getByRole("button", { name: "Remove scan.pdf" }).click()
  await expect(chips(page)).toHaveCount(0)
  await expect(send).toBeEnabled()
})

test("Enter with a no-text PDF attached says why nothing was sent", async ({
  page,
}) => {
  await signInAsDev(page)
  await pick(page, [fixture(SCAN, "application/pdf")])
  await expect(chips(page)).toHaveText([/scan\.pdf.*No text found/])
  const message = page.getByRole("textbox", { name: "Message" })
  await message.press("Enter")
  await message.press("Enter")
  await expect(page.getByText("scan.pdf has no text to read")).toHaveCount(1)
})

test("the PDF reader loads only once a PDF is picked", async ({ page }) => {
  const scripts: string[] = []
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(request.url())
  })
  await signInAsDev(page)
  expect(
    scripts.filter((url) => /\/assets\/[^/-]*pdf[^/-]*-/i.test(url))
  ).toEqual([])
  await pick(page, [NOTES])
  await expect(chips(page)).toHaveCount(1)
  expect(
    scripts.filter((url) => /\/assets\/[^/-]*pdf[^/-]*-/i.test(url)).length
  ).toBeGreaterThan(0)
})

test("Back closes a sent photo's viewer and stays in the chat", async ({
  page,
}) => {
  await signInAsDev(page)
  await pick(page, [SMALL])
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}$/)
  const chat = page.url()
  await page
    .getByRole("button", { name: /^View / })
    .first()
    .click()
  const viewer = page.getByRole("dialog", { name: "small.jpg" })
  await expect(viewer).toBeVisible()
  await page.goBack()
  await expect(viewer).toHaveCount(0)
  expect(page.url()).toBe(chat)
})

// A sent photo's viewer is a sheet on a phone: it once collapsed to a 16px strip at the bottom, because the question's `self-end` also applied to the sheet's fixed host and shrank it to nothing (seen in the iOS Simulator).
test.describe("on a touch phone", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  test("+ is a menu of Camera, Photos and Files, each opening its own picker", async ({
    page,
  }) => {
    await signInAsDev(page)
    const picker = async (name: string) => {
      const chooser = page.waitForEvent("filechooser")
      await page.getByRole("button", { name: "Attach" }).tap()
      await page.getByRole("menuitem", { name }).tap()
      return chooser
    }
    // Each picker asks for its own kind: the camera takes one image, Photos images, Files anything the app reads.
    const camera = await picker("Camera")
    expect(camera.isMultiple()).toBe(false)
    const photos = await picker("Photos")
    expect(photos.isMultiple()).toBe(true)
    const files = await picker("Files")
    await files.setFiles([SMALL])
    await expect(
      page.getByRole("list", { name: "Attached files" }).locator("img")
    ).toHaveCount(1)
  })

  test("the + menu opens above the composer, inside the screen, at rest and with the keyboard up", async ({
    page,
  }) => {
    await signInAsDev(page)
    const attach = page.getByRole("button", { name: "Attach" })
    const menu = page.getByRole("menu")
    const form = page.locator("form")
    const expectPlaced = async () => {
      await expect(menu).toBeVisible()
      await settled(page)
      await expectClearOf(menu, form)
      const box = (await menu.boundingBox()) ?? {
        x: -1,
        y: -1,
        width: 0,
        height: 0,
      }
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(390)
    }
    // At rest, from the one-row composer.
    await attach.tap()
    await expectPlaced()
    await page.keyboard.press("Escape")
    await expect(menu).toBeHidden()
    // With the keyboard up the composer is on its two rows, a short window above it.
    await page.getByRole("textbox", { name: "Message" }).tap()
    await fakeKeyboard(page, 500)
    await attach.tap()
    await expectPlaced()
    await page.keyboard.press("Escape")
    await closeKeyboard(page)
    await page.getByRole("textbox", { name: "Message" }).blur()
    await attach.tap()
    await expectPlaced()
  })

  test("a sent photo opens as a sheet with the picture showing", async ({
    page,
  }) => {
    await signInAsDev(page)
    await pick(page, [SMALL])
    await page.getByRole("button", { name: "Send" }).tap()
    await page
      .getByRole("button", { name: /^View / })
      .first()
      .tap()
    const viewer = page.getByRole("dialog", { name: "small.jpg" })
    await expect(viewer.getByRole("img", { name: "small.jpg" })).toBeVisible()
    await expectFillsScreen(viewer)
    expect((await viewer.boundingBox())?.height ?? 0).toBeGreaterThan(200)
  })
})
