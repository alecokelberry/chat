// Keeps toasts off the controls at the bottom of the screen: anything marked `data-toast-avoid` (the composer, the drawer's footer row) that sits under where a toast would show raises `--toast-lift` on <html> to its height, and the toast region in app.css sits above it.
// It measures again when the page's elements, the window or a transition change, since a drawer sliding open or a composer growing moves them.
// The toast's span is the one app.css gives the region: the page's gutters on a phone, a 356px column at the right from 48rem.

const TOAST_WIDTH = 356

function measure() {
  const wide = matchMedia("(min-width: 48rem)").matches
  const right = innerWidth - (wide ? 24 : 16)
  const left = wide ? right - TOAST_WIDTH : 16
  let lift = 0
  for (const el of document.querySelectorAll("[data-toast-avoid]")) {
    const box = el.getBoundingClientRect()
    if (
      box.width > 0 &&
      box.right > left &&
      box.left < right &&
      box.bottom > 0 &&
      box.top < innerHeight
    )
      lift = Math.max(lift, innerHeight - box.top)
  }
  document.documentElement.style.setProperty("--toast-lift", `${lift}px`)
}

/** Starts measuring; returns the stop. */
export function watchToastLift() {
  let frame = 0
  const later = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  }
  const sizes = new ResizeObserver(later)
  const seen = new Set<Element>()
  const look = () => {
    for (const el of document.querySelectorAll("[data-toast-avoid]"))
      if (!seen.has(el)) {
        seen.add(el)
        sizes.observe(el)
      }
    later()
  }
  const changes = new MutationObserver(look)
  changes.observe(document.body, { childList: true, subtree: true })
  addEventListener("resize", later)
  addEventListener("transitionend", later, true)
  look()
  return () => {
    cancelAnimationFrame(frame)
    changes.disconnect()
    sizes.disconnect()
    removeEventListener("resize", later)
    removeEventListener("transitionend", later, true)
    document.documentElement.style.removeProperty("--toast-lift")
  }
}
