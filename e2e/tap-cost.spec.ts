import { expect, replies, send, signInAsDev, test } from "./session"

// A tap in a long chat shouldn't restyle the whole page (src/components/ui/
// focus-modality.tsx, app.css's offscreen-turn). These count what a tap
// writes and read the computed style, not timings.

test("taps write data-pointer once per pointer type, and past turns skip rendering", async ({
  page,
}) => {
  await signInAsDev(page)
  await send(page, "First question")
  await expect(replies(page)).toContainText("Done.")
  await send(page, "Second question")
  await expect(replies(page)).toHaveCount(2)

  const box = page.getByRole("textbox")
  await box.click()
  await expect(page.locator("html")).toHaveAttribute("data-pointer", "mouse")
  const written = await page.evaluateHandle(() => {
    const writes: string[] = []
    new MutationObserver((records) => {
      for (const r of records) writes.push(r.attributeName ?? "")
    }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-pointer"],
    })
    return writes
  })
  for (let i = 0; i < 4; i++) await box.click()
  await page.getByRole("button", { name: "Send" }).hover()
  const writes = await written.jsonValue()
  // The page is already marked "mouse": more taps and moves change nothing.
  expect(writes).toEqual([])

  const mode = await replies(page)
    .first()
    .evaluate((el) => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        const value = getComputedStyle(node).contentVisibility
        if (value === "auto") return value
      }
      return "visible"
    })
  expect(mode).toBe("auto")

  // A real change of pointer type still writes it.
  await page.evaluate(() =>
    document.body.dispatchEvent(
      new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })
    )
  )
  await expect(page.locator("html")).toHaveAttribute("data-pointer", "touch")

  // Keyboard still shows focus rings: Tab clears the pointer mark.
  await page.keyboard.press("Tab")
  await expect(page.locator("html")).not.toHaveAttribute("data-pointer")
})

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true })

  test("the page starts marked touch, so the first tap restyles nothing", async ({
    page,
  }) => {
    await signInAsDev(page)
    await expect(page.locator("html")).toHaveAttribute("data-pointer", "touch")
  })
})
