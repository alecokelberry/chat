// Viewport: follows what's on screen with ui-sdk's bindViewport. <html> gets --visual-viewport-height (it shrinks above the iPhone keyboard) and data-keyboard.
// It also sets data-keyboard-fit with --keyboard-fit-top/-height for the app shell (lib/keyboard-fit.ts decides). ui-sdk ships bindViewport only from its root entry. Rendered once, by the root document.
// On a phone it also keeps iOS from panning the page: when a field in the shell takes focus (keepPageStill), on a drag (holdDrags), or after one (undoPan).
import { bindViewport } from "@ui-sdk/core"
import { useEffect } from "react"

import { keyboardFit } from "@/lib/keyboard-fit"

const inShell = (element: Element | null) =>
  (element?.closest(".keyboard-fit") ?? null) !== null

/** iOS measures a field as it takes focus, and pans the page (header, Search and all) if the keyboard would cover it.
 *  For that one frame a field in the shell sits above the screen, where nothing covers it; the shell then shrinks to the room left. */
function keepPageStill(event: FocusEvent) {
  const field = event.target
  if (
    !(field instanceof HTMLTextAreaElement) ||
    !inShell(field) ||
    !matchMedia("(pointer: coarse)").matches
  )
    return
  field.style.setProperty("translate", "0 -200dvh")
  requestAnimationFrame(() => field.style.removeProperty("translate"))
}

/** Drags the focused field can't scroll would pan the page (the shell's touch-action stops at a field: it scrolls itself). */
function holdDrags(field: EventTarget | null) {
  if (!(field instanceof HTMLTextAreaElement) || !inShell(field)) return
  const scrolls = field.scrollHeight > field.clientHeight
  field.style.setProperty("touch-action", scrolls ? "auto" : "pinch-zoom")
}

/** If the page is panned anyway while the keyboard is up, Search would open above the screen. Once the pan settles, the page goes back; the shell follows the pan, so nothing appears to move. */
function undoPan() {
  if (
    document.documentElement.hasAttribute("data-keyboard-fit") &&
    window.visualViewport?.scale === 1 &&
    inShell(document.activeElement)
  )
    window.scrollTo(0, 0)
}

export function Viewport() {
  useEffect(() => {
    const root = document.documentElement
    const visual = window.visualViewport
    let keyboard = 0
    let on = false
    const fit = () => {
      const next = keyboardFit(on, {
        keyboard,
        offsetTop: visual?.offsetTop ?? 0,
        scrollY: window.scrollY,
        scale: visual?.scale ?? 1,
        height: visual?.height ?? window.innerHeight,
      })
      on = next.on
      root.toggleAttribute("data-keyboard-fit", on)
      if (on) {
        root.style.setProperty("--keyboard-fit-top", `${next.top}px`)
        root.style.setProperty("--keyboard-fit-height", `${next.height}px`)
      }
    }
    const stop = bindViewport(root, {
      onChange: (viewport) => {
        const opened = keyboard === 0 && viewport.keyboard > 0
        keyboard = viewport.keyboard
        fit()
        if (!opened || !inShell(document.activeElement)) return
        // The page stays still, so a question being edited is brought above the keyboard here, with its Save.
        document.activeElement
          ?.closest("[data-slot=message]")
          ?.scrollIntoView({ block: "nearest" })
      },
    })
    // ui-sdk fires only when its own numbers change; the pan shows up in these first (Safari's scrollY leads offsetTop by ~0.4 s).
    document.addEventListener("focusin", keepPageStill)
    // A resize covers what fires no input event: a send clearing the draft, or the keyboard changing its tallest.
    const sized = new ResizeObserver(([entry]) =>
      holdDrags(entry?.target ?? null)
    )
    const typed = (event: Event) => holdDrags(event.target)
    const watch = (event: FocusEvent) => {
      sized.disconnect()
      if (event.target instanceof HTMLTextAreaElement)
        sized.observe(event.target)
    }
    document.addEventListener("focusin", watch)
    document.addEventListener("input", typed)
    document.addEventListener("scrollend", undoPan)
    visual?.addEventListener("resize", fit)
    visual?.addEventListener("scroll", fit)
    window.addEventListener("scroll", fit, { passive: true })
    return () => {
      stop()
      document.removeEventListener("focusin", keepPageStill)
      sized.disconnect()
      document.removeEventListener("focusin", watch)
      document.removeEventListener("input", typed)
      document.removeEventListener("scrollend", undoPan)
      visual?.removeEventListener("resize", fit)
      visual?.removeEventListener("scroll", fit)
      window.removeEventListener("scroll", fit)
      root.removeAttribute("data-keyboard-fit")
      root.style.removeProperty("--keyboard-fit-top")
      root.style.removeProperty("--keyboard-fit-height")
    }
  }, [])
  return null
}
