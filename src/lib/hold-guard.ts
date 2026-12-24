// useHoldGuard: a finger that long-presses to open a context menu then lifts, and the browser sends a click to what is under it. That click would close the menu (an outside press) or open the row's link, so the guard refuses both until the release has passed.
import { useRef } from "react"

type OpenChange = (
  open: boolean,
  details: {
    reason: string
    event?: Event
    cancel: () => void
  }
) => void

export function useHoldGuard() {
  const holding = useRef(false)
  const onOpenChange: OpenChange = (open, details) => {
    if (open) {
      const event = details.event
      if (event instanceof PointerEvent && event.pointerType === "touch") {
        holding.current = true
        // A hold can end in pointercancel (the browser takes the gesture over); a timeout covers neither firing.
        const release = () => {
          clearTimeout(giveUp)
          for (const type of ["pointerup", "pointercancel"])
            document.removeEventListener(type, release, true)
          setTimeout(() => (holding.current = false), 400)
        }
        const giveUp = setTimeout(release, 10_000)
        for (const type of ["pointerup", "pointercancel"])
          document.addEventListener(type, release, {
            once: true,
            capture: true,
          })
      }
    } else if (holding.current && details.reason === "outside-press") {
      details.cancel()
    }
  }
  const onClickCapture = (event: { preventDefault: () => void }) => {
    if (holding.current) event.preventDefault()
  }
  return { onOpenChange, onClickCapture }
}
