// Viewport: follows what's on screen with ui-sdk's bindViewport. <html> gets --visual-viewport-height (it shrinks above the iPhone keyboard) and data-keyboard.
// It also sets data-keyboard-fit with --keyboard-fit-top/-height for the app shell (lib/keyboard-fit.ts decides). ui-sdk ships bindViewport only from its root entry. Rendered once, by the root document.
import { bindViewport } from "@ui-sdk/core"
import { useEffect } from "react"

import { keyboardFit } from "@/lib/keyboard-fit"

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
        keyboard = viewport.keyboard
        fit()
      },
    })
    // ui-sdk fires only when its own numbers change; the pan shows up in these first (Safari's scrollY leads offsetTop by ~0.4 s).
    visual?.addEventListener("resize", fit)
    visual?.addEventListener("scroll", fit)
    window.addEventListener("scroll", fit, { passive: true })
    return () => {
      stop()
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
