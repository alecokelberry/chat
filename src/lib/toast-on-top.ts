// Keeps the toast region last in the top layer while a toast shows, so its Undo takes its own tap.
// ui-sdk raises the region only when a layer's own popup opens, not a backdrop: one shown after the region (the phone drawer's clear one) sat above the toast, took Undo's tap and closed the drawer, so the chat stayed deleted.
// So any popover that opens while a toast shows, and each new toast, puts the region back on top.

/** What this needs of a toaster: ui-sdk's `toast`. */
interface Toaster {
  toasts(): readonly unknown[]
  subscribe(listener: () => void): () => void
}

const REGION = '[data-slot="toast-region"]'

function raise(doc: Document) {
  const region = doc.querySelector<HTMLElement>(`${REGION}[popover]`)
  if (region === null) return
  const focused = doc.activeElement
  try {
    if (region.matches(":popover-open")) region.hidePopover()
    region.showPopover()
  } catch {
    // No popovers in this browser (nothing can cover it), or one is mid-change: the next toggle tries again.
  }
  if (focused instanceof HTMLElement && focused !== doc.activeElement)
    focused.focus({ preventScroll: true })
}

/** Starts keeping `toaster`'s region on top; returns the stop. */
export function keepToastsOnTop(toaster: Toaster, doc = document) {
  const showing = () => toaster.toasts().length > 0
  const onToggle = (event: Event) => {
    const { target } = event
    if (
      event instanceof ToggleEvent &&
      event.newState === "open" &&
      target instanceof Element &&
      target.closest(REGION) === null &&
      showing()
    )
      raise(doc)
  }
  let count = toaster.toasts().length
  let frame = 0
  const stopToasts = toaster.subscribe(() => {
    const next = toaster.toasts().length
    // A new toast renders in the next commit, so the region is raised once it's in the page.
    if (next > count) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => showing() && raise(doc))
    }
    count = next
  })
  doc.addEventListener("toggle", onToggle, true)
  return () => {
    stopToasts()
    cancelAnimationFrame(frame)
    doc.removeEventListener("toggle", onToggle, true)
  }
}
