// Replays a tap that landed before React hydrated. The server-rendered page shows first, and a button has no
// handler until hydration, so that tap was dropped. EARLY_TAPS_SCRIPT (inline in the head) records the
// tapped controls marked data-early-tap; ReplayEarlyTaps, mounted once hydrated, clicks each one once React
// owns it. Only controls that open or toggle something carry the mark: never Delete, Send or anything hard to undo.
import { useEffect } from "react"

const CONTROL = "[data-early-tap]"
const MAX_AGE_MS = 10_000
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

// The replay runs from a timer, not the effect body: in development StrictMode mounts, unmounts and mounts
// again, resetting state, so a click made in the first mount's effect would be undone. Cleanup cancels the timer.
export function ReplayEarlyTaps() {
  useEffect(() => {
    let timer = 0
    const replay = () => {
      const early = window.__earlyTaps
      if (early === undefined) return
      early.stop()
      const now = Date.now()
      early.taps = early.taps.filter(({ el, at }) => {
        if (!el.isConnected || now - at >= MAX_AGE_MS) return false
        if (!hydrated(el)) return true
        if (!el.matches(':disabled, [aria-disabled="true"]')) el.click()
        return false
      })
      if (early.taps.length > 0) timer = window.setTimeout(replay, RETRY_MS)
      else window.__earlyTaps = undefined
    }
    timer = window.setTimeout(replay, 0)
    return () => window.clearTimeout(timer)
  }, [])
  return null
}
