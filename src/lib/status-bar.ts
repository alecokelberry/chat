// The iOS status bar and Safari's toolbar follow the page, not our scrims: iOS paints them from a fixed bar at the edge, looks again only when one is added or removed, and takes nothing while a top-layer popover shows.
// nudgeStatusBar shows such a bar for a frame (lifting open popovers out), in the page color after a theme change or, from scrim-status-bar.ts, in a scrim's dimmed color.

/** Makes iOS recolor the status bar from the new background: WebKit samples the top and bottom edges only when a fixed or sticky bar is added or removed,
 *  never while a top-layer popover shows, so one frame shows such a bar and lifts the open popovers out (liftOut). Returns its cleanup. */
export function nudgeStatusBar(color = "var(--background)", done = () => {}) {
  let undo = () => {}
  let second = 0
  const first = requestAnimationFrame(() => {
    const strips = ["top:0", "bottom:0"].map((edge) => {
      const strip = document.createElement("div")
      strip.ariaHidden = "true"
      strip.dataset.slot = "status-bar-nudge"
      strip.style.cssText = `position:fixed;left:0;right:0;${edge};height:16px;background:${color};opacity:0.12;pointer-events:none;z-index:2147483647`
      return strip
    })
    // navigator.standalone is iOS's alone.
    const putBack =
      "standalone" in navigator
        ? [...document.querySelectorAll<HTMLElement>(":popover-open")].map(
            liftOut
          )
        : []
    for (const strip of strips) document.body.appendChild(strip)
    undo = () => {
      undo = () => {}
      for (const strip of strips) strip.remove()
      // One put-back that throws (a popover ui-sdk changed meanwhile) must not stop the rest.
      for (const back of putBack) {
        try {
          back()
        } catch {
          continue
        }
      }
      done()
    }
    second = requestAnimationFrame(() => undo())
  })
  return () => {
    cancelAnimationFrame(first)
    cancelAnimationFrame(second)
    undo()
  }
}

function liftOut(el: HTMLElement, index: number) {
  const box = el.getBoundingClientRect()
  const focused = document.activeElement
  const dim = backdropFill(el)
  const set: [string, string][] = [
    ["display", getComputedStyle(el).display],
    ["z-index", String(2147483000 + index)],
    ["width", `${box.width}px`],
    ["height", `${box.height}px`],
  ]
  if (dim !== null) set.push(["background-color", dim])
  const before = set.map(([name]): [string, string] => [
    name,
    el.style.getPropertyValue(name),
  ])
  for (const [name, value] of set) el.style.setProperty(name, value)
  el.hidePopover()
  const moved = el.getBoundingClientRect()
  const shift = `${box.x - moved.x}px ${box.y - moved.y}px`
  const translate = el.style.getPropertyValue("translate")
  if (moved.x !== box.x || moved.y !== box.y)
    el.style.setProperty("translate", shift)
  return () => {
    if (!el.isConnected) return
    el.showPopover()
    for (const [name, value] of before) el.style.setProperty(name, value)
    el.style.setProperty("translate", translate)
    if (focused instanceof HTMLElement && document.activeElement !== focused)
      focused.focus({ preventScroll: true })
  }
}

export function backdropFill(el: HTMLElement) {
  const backdrop = getComputedStyle(el, "::backdrop")
  const rgb = /rgba?\(([^)]+)\)/.exec(backdrop.backgroundColor)?.[1]
  if (rgb === undefined) return null
  const [r, g, b, a = 1] = rgb.split(",").map(Number)
  const alpha = a * Number(backdrop.opacity)
  return alpha > 0 ? `rgb(${r} ${g} ${b} / ${alpha})` : null
}
