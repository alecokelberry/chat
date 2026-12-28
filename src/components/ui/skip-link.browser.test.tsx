import { describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

import { SkipLink } from "./skip-link"

// SkipLink is the first Tab stop: it shows on focus and moves focus to #main itself, so the address keeps no #main.

describe("SkipLink", () => {
  it("is the first Tab stop, visible, and Enter moves focus to the page", async () => {
    const screen = await render(
      <>
        <SkipLink />
        <nav>
          <button type="button">Sidebar</button>
        </nav>
        <main id="main" tabIndex={-1}>
          <button type="button">First in page</button>
        </main>
      </>
    )
    await userEvent.tab()
    const skip = screen.getByRole("link", { name: "Skip to content" })
    await expect.element(skip).toHaveFocus()
    await expect.element(skip).toBeInViewport()
    await userEvent.keyboard("{Enter}")
    await expect.element(screen.getByRole("main")).toHaveFocus()
    expect(location.hash).toBe("")
    await userEvent.tab()
    await expect
      .element(screen.getByRole("button", { name: "First in page" }))
      .toHaveFocus()
  })
})
