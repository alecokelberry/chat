// Focus rings follow the keyboard: a click or tap marks the page data-pointer, Tab or an arrow key outside a text field clears it.
// The focus-visible and keyboard variants (app.css) check it. Rendered once, by the root document.
import { useEffect } from "react"

const NAV_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
])

export function FocusModality() {
  useEffect(() => {
    const root = document.documentElement
    // Written only when the type changes: a write restyles the whole page, which a long chat feels on every tap.
    const onPointer = (event: PointerEvent) => {
      const type = event.pointerType || "mouse"
      if (root.getAttribute("data-pointer") !== type)
        root.setAttribute("data-pointer", type)
    }
    const onMove = (event: PointerEvent) => {
      if (root.hasAttribute("data-pointer")) onPointer(event)
    }
    // A phone starts marked touch: the first tap would otherwise flip the mark and restyle the whole page right as it lands.
    if (
      !root.hasAttribute("data-pointer") &&
      matchMedia("(hover: none) and (pointer: coarse)").matches
    )
      root.setAttribute("data-pointer", "touch")
    const onKey = (event: KeyboardEvent) => {
      const typing =
        event.target instanceof HTMLElement &&
        event.target.matches("input, textarea, [contenteditable='true']")
      if (event.key === "Tab" || (NAV_KEYS.has(event.key) && !typing))
        root.removeAttribute("data-pointer")
    }
    window.addEventListener("pointerdown", onPointer, true)
    window.addEventListener("pointermove", onMove, {
      capture: true,
      passive: true,
    })
    window.addEventListener("keydown", onKey, true)
    return () => {
      window.removeEventListener("pointerdown", onPointer, true)
      window.removeEventListener("pointermove", onMove, true)
      window.removeEventListener("keydown", onKey, true)
    }
  }, [])
  return null
}
