// Replays a tap that landed before React hydrated. The server-rendered page shows first, and a button has no
// handler until hydration, so that tap was dropped. EARLY_TAPS_SCRIPT (inline in the head) records the
// tapped controls marked data-early-tap; ReplayEarlyTaps, mounted once hydrated, clicks each one once React
// owns it. Only controls that open or toggle something carry the mark: never Delete, Send or anything hard to undo.
import { useEffect } from "react"

import { settleTaps } from "@/lib/early-taps"

const CONTROL = "[data-early-tap]"
const RETRY_MS = 50

export const EARLY_TAPS_SCRIPT = `(() => {
  const taps = []
  const record = (event) => {
    const el = event.isTrusted && event.target instanceof Element ? event.target.closest(${JSON.stringify(CONTROL)}) : null
    // A node React already owns gets this click from its own handler: replaying it too would fire twice.
    const owned = el && Object.keys(el).some((key) => key.startsWith("__reactFiber$"))
    if (el && !owned && !taps.some((tap) => tap.el === el)) taps.push({ el, at: Date.now() })
  }
  addEventListener("click", record, true)
  window.__earlyTaps = { taps, stop: () => removeEventListener("click", record, true) }
})()`

declare global {
  interface Window {
    __earlyTaps?: { taps: { el: HTMLElement; at: number }[]; stop: () => void }
  }
}

/** React marks a node it has hydrated with a __reactFiber$ key; before that a click on it reaches no handler. */
const hydrated = (el: Element) =>
  Object.keys(el).some((key) => key.startsWith("__reactFiber$"))

// Runs from a timer, not the effect body: StrictMode's second mount would undo a click made in the first.
export function ReplayEarlyTaps() {
  useEffect(() => {
    let timer = 0
    const replay = () => {
      const early = window.__earlyTaps
      if (early === undefined) return
      const { click, keep } = settleTaps(early.taps, Date.now(), (el) => ({
        connected: el.isConnected,
        hydrated: hydrated(el),
        disabled: el.matches(':disabled, [aria-disabled="true"]'),
      }))
      for (const el of click) el.click()
      early.taps = keep
      // Keep recording while a marked control is still waiting to hydrate (a lazy part can hydrate late).
      const waiting = Array.from(document.querySelectorAll(CONTROL)).some(
        (el) => !hydrated(el)
      )
      if (keep.length > 0 || waiting)
        timer = window.setTimeout(replay, RETRY_MS)
      else {
        early.stop()
        window.__earlyTaps = undefined
      }
    }
    timer = window.setTimeout(replay, 0)
    return () => window.clearTimeout(timer)
  }, [])
  return null
}
