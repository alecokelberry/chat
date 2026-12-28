// useHoldGuard: a finger that long-presses to open a context menu then lifts, and the browser sends a click to what is under it. That click would close the menu (an outside press) or open the row's link, so the guard refuses both until the release has passed.
import { useState } from "react"

type OpenChange = (
  open: boolean,
  details: {
    reason: string
    event?: Event
    cancel: () => void
  }
) => void

export function useHoldGuard() {
  const [guard] = useState(() => holdGuard())
  return guard
}

export function holdGuard(page: () => EventTarget = () => document) {
  let holding = false
  const onOpenChange: OpenChange = (open, details) => {
    if (open) {
      const event = details.event
      if (event && "pointerType" in event && event.pointerType === "touch") {
        holding = true
        // A hold can end in pointercancel (the browser takes the gesture over). The installed app can send
        // neither (#539), so the next finger down ends it at once; a timeout covers no event at all.
        const ends = ["pointerup", "pointercancel", "pointerdown"]
        const release = (ended?: Event) => {
          clearTimeout(giveUp)
          for (const type of ends)
            page().removeEventListener(type, release, true)
          if (ended?.type === "pointerdown") holding = false
          else setTimeout(() => (holding = false), 400)
        }
        const giveUp = setTimeout(release, 10_000)
        for (const type of ends)
          page().addEventListener(type, release, {
            once: true,
            capture: true,
          })
      }
    } else if (holding && details.reason === "outside-press") {
      details.cancel()
    }
  }
  const onClickCapture = (event: { preventDefault: () => void }) => {
    if (holding) event.preventDefault()
  }
  return { onOpenChange, onClickCapture }
}
