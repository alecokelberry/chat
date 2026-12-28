import { describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"

import { PressFeedback } from "./press-feedback"

// PressFeedback's pointer rules, in a real browser: a press is marked data-pressing for at least 90ms, one press at a time, and a drag off the control lets it go.

const down = { bubbles: true, button: 0 }

function pointer(type: string, target: Element, at: PointerEventInit = down) {
  target.dispatchEvent(new PointerEvent(type, at))
}

async function setup() {
  const screen = await render(
    <>
      <PressFeedback />
      <a href="/">New Chat</a>
      <button type="button">Dev</button>
    </>
  )
  return {
    link: screen.getByRole("link", { name: "New Chat" }).element(),
    button: screen.getByRole("button", { name: "Dev" }).element(),
  }
}

describe("PressFeedback", () => {
  it("keeps a quick tap's press for at least 90ms", async () => {
    const { link } = await setup()
    const held = await new Promise<number>((resolve) => {
      const start = performance.now()
      new MutationObserver(() => {
        if (!link.hasAttribute("data-pressing"))
          resolve(performance.now() - start)
      }).observe(link, { attributes: true })
      pointer("pointerdown", link)
      pointer("pointerup", link)
    })
    expect(held).toBeGreaterThanOrEqual(85)
  })

  it("marks and clears the press as the finger lands and lifts", async () => {
    const { link } = await setup()
    const seen: boolean[] = []
    new MutationObserver((records) => {
      for (const record of records)
        if (record.attributeName === "data-pressing")
          seen.push(link.hasAttribute("data-pressing"))
    }).observe(link, { attributes: true })
    pointer("pointerdown", link)
    await expect.poll(() => link.hasAttribute("data-pressing")).toBe(true)
    pointer("pointerup", link)
    await expect.poll(() => link.hasAttribute("data-pressing")).toBe(false)
    expect(seen).toEqual([true, false])
  })

  it("lets a quick press on another control clear the first", async () => {
    const { link, button } = await setup()
    pointer("pointerdown", link)
    pointer("pointerup", link)
    pointer("pointerdown", button)
    expect(link.hasAttribute("data-pressing")).toBe(false)
    expect(button.hasAttribute("data-pressing")).toBe(true)
  })

  it("lets go when the finger drags off the control", async () => {
    const { link } = await setup()
    const box = link.getBoundingClientRect()
    const inside = {
      ...down,
      clientX: box.left + 2,
      clientY: box.top + 2,
    }
    pointer("pointerdown", link, inside)
    expect(link.hasAttribute("data-pressing")).toBe(true)
    pointer("pointermove", link, {
      ...inside,
      clientX: box.right + 200,
      clientY: box.bottom + 200,
    })
    await expect.poll(() => link.hasAttribute("data-pressing")).toBe(false)
  })
})
