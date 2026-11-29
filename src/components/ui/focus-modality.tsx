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
    const onPointer = (event: PointerEvent) =>
      root.setAttribute("data-pointer", event.pointerType || "mouse")
    const onMove = (event: PointerEvent) => {
      const last = root.getAttribute("data-pointer")
      if (last !== null && last !== (event.pointerType || "mouse"))
        onPointer(event)
    }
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
