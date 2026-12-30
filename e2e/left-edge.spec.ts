import type { Locator, Page } from "@playwright/test"

import { expect, openDrawer, send, signInAsDev, test } from "./session"

// One left line (DESIGN.md, Left edge): in the sidebar and the phone drawer the icons, section labels, chat titles and the
// avatar start on the chat rows' text line, 12px inside a row; at 640 and wider the composer's text starts on the reply's.
const TOLERANCE = 0.5

const textLeft = (target: Locator) =>
  target.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if ((node.textContent ?? "").trim() !== "") {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getBoundingClientRect().left
      }
    }
    throw new Error("No text in the element")
  })
const boxLeft = (target: Locator) =>
  target.evaluate((el) => el.getBoundingClientRect().left)

// The drawer's New Chat and avatar are round buttons in its bottom bar, and its Files is the tab bar's, so only the computer's column has them on the line, and the drawer lists chats with no day labels, so only the column has "Older".
async function expectOneLine(scope: Locator, { column = true } = {}) {
  const row = scope.getByRole("link", { name: "Seeded for an agent" })
  // Other specs in the same run add chats, which can push the seeded one behind "Show more".
  await expect(scope.getByRole("link").first()).toBeVisible()
  const more = scope.getByRole("button", { name: "Show more" })
  if ((await more.count()) > 0) await more.click()
  await expect(row).toBeVisible()
  const line = await textLeft(row)
  const near = (value: number) => expect(value).toBeCloseTo(line, 0)
  for (const label of column ? ["Pinned", "Older"] : ["Pinned"])
    near(await textLeft(scope.getByRole("heading", { name: label })))
  near(
    await textLeft(scope.getByRole("button", { name: "Chats", exact: true }))
  )
  const icons = column
    ? [
        scope.getByRole("link", { name: "New Chat" }).locator("svg").first(),
        scope.locator("[data-slot=avatar]"),
        scope.getByRole("button", { name: "Files" }).locator("svg").first(),
      ]
    : []
  for (const icon of icons)
    expect(Math.abs((await boxLeft(icon)) - line)).toBeLessThanOrEqual(
      TOLERANCE
    )
  return line
}

test.describe("at 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("the sidebar's icons, labels, titles and avatar share the row text line", async ({
    page,
  }) => {
    await signInAsDev(page)
    const sidebar = page.getByRole("navigation", { name: "Chats" })
    const line = await expectOneLine(sidebar)
    const trigger = sidebar.getByRole("button", { name: "Sidebar" })
    expect(
      Math.abs((await boxLeft(trigger.locator("svg"))) - line)
    ).toBeLessThanOrEqual(TOLERANCE)
  })

  test("the collapsed rail keeps its icons centered", async ({ page }) => {
    await signInAsDev(page)
    const sidebar = page.getByRole("navigation", { name: "Chats" })
    await sidebar.getByRole("button", { name: "Sidebar" }).click()
    await expect(sidebar).toHaveCSS("width", "56px")
    for (const icon of [
      sidebar.getByRole("button", { name: "Sidebar" }).locator("svg"),
      sidebar.getByRole("link", { name: "New Chat" }).locator("svg").first(),
      sidebar.getByRole("button", { name: "Files" }).locator("svg").first(),
    ]) {
      const box = await icon.boundingBox()
      expect(box).not.toBeNull()
      expect(
        Math.abs((box?.x ?? 0) + (box?.width ?? 0) / 2 - 28)
      ).toBeLessThanOrEqual(1)
    }
  })

  test("the composer's text starts on the reply's text", async ({ page }) => {
    await signInAsDev(page)
    await send(page, "A question")
    const reply = page.getByRole("article", { name: "Reply" }).first()
    await expect(reply).toBeVisible()
    const field = page.getByRole("textbox", { name: "Message" })
    await field.fill("Words")
    const caret = (target: Locator) =>
      target.evaluate((el) => {
        const style = getComputedStyle(el)
        return (
          el.getBoundingClientRect().left +
          parseFloat(style.paddingLeft) +
          parseFloat(style.borderLeftWidth)
        )
      })
    expect(
      Math.abs((await caret(field)) - (await textLeft(reply)))
    ).toBeLessThanOrEqual(TOLERANCE)
  })
})

test.describe("at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("the drawer's icons, labels and titles share the row text line", async ({
    page,
  }: {
    page: Page
  }) => {
    await signInAsDev(page)
    const drawer = await openDrawer(page)
    await expectOneLine(drawer, { column: false })
  })
})
