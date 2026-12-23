// The iOS status bar and Safari's toolbar follow the page, not our scrims: iOS paints them from a fixed bar at the top or bottom edge, looks again only when one is added or removed, and takes nothing while a top-layer popover shows.
// nudgeStatusBar lifts the open popovers out for one frame behind such a bar; watchScrim calls it with the dimmed color when a sheet, drawer or dialog has settled open (or shut), so the bar dims and clears with the scrim.
// iOS alone (navigator.standalone is there): on other browsers there is no bar to color.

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
      for (const strip of strips) strip.remove()
      for (const back of putBack) back()
      undo = () => {}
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
    el.showPopover()
    for (const [name, value] of before) el.style.setProperty(name, value)
    el.style.setProperty("translate", translate)
    if (focused instanceof HTMLElement && document.activeElement !== focused)
      focused.focus({ preventScroll: true })
  }
}

function backdropFill(el: HTMLElement) {
  const backdrop = getComputedStyle(el, "::backdrop")
  const rgb = /rgba?\(([^)]+)\)/.exec(backdrop.backgroundColor)?.[1]
  if (rgb === undefined) return null
  const [r, g, b, a = 1] = rgb.split(",").map(Number)
  const alpha = a * Number(backdrop.opacity)
  return alpha > 0 ? `rgb(${r} ${g} ${b} / ${alpha})` : null
}

/** A color variable as the browser resolves it: rgb channels and alpha. */
function resolved(variable: string) {
  const probe = document.createElement("span")
  probe.style.color = `var(${variable})`
  document.body.appendChild(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  const [r = 0, g = 0, b = 0, a = 1] = (/\(([^)]+)\)/.exec(color)?.[1] ?? "")
    .split(/[ ,/]+/)
    .map(Number)
  return { r, g, b, a }
}

/** The page's color under `alpha` of the scrim, as a plain rgb color: iOS reads the bar's background color, not a layer over it. */
function dimmedBackground(alpha: number) {
  const scrim = resolved("--overlay")
  const page = resolved("--background")
  const mix = (over: number, under: number) =>
    Math.round(over * alpha + under * (1 - alpha))
  return `rgb(${mix(scrim.r, page.r)} ${mix(scrim.g, page.g)} ${mix(scrim.b, page.b)})`
}

/** The share of the page the open scrims dim: each dimming popover (a backdrop of its own, or a ::backdrop) adds its layer, so a sheet over the drawer dims twice. */
function scrimAlpha() {
  const layer = resolved("--overlay").a
  let clear = 1
  for (const el of document.querySelectorAll<HTMLElement>(":popover-open")) {
    const own = (el.dataset.slot ?? "").endsWith("-backdrop")
    if (own || backdropFill(el) !== null) clear *= 1 - layer
  }
  return 1 - clear
}

const settledMotion = () =>
  Promise.allSettled(
    document
      .getAnimations()
      .filter(
        (a) =>
          a.timeline === document.timeline &&
          a.effect?.getComputedTiming().endTime !== Infinity
      )
      .map((a) => a.finished)
  ).then(
    () => new Promise<void>((frame) => requestAnimationFrame(() => frame()))
  )

/** Keeps the bar dimmed with the scrims once they've settled. Returns its cleanup. */
export function watchScrim() {
  if (!("standalone" in navigator)) return () => {}
  let applied = 0
  const state = { running: false, busy: () => state.running }
  let ticket = 0
  let stop = () => {}
  const sync = async () => {
    const mine = ++ticket
    if (state.running) return
    await settledMotion()
    if (mine !== ticket || state.busy()) return
    const alpha = Number(scrimAlpha().toFixed(3))
    if (alpha === applied) return
    applied = alpha
    state.running = true
    stop = nudgeStatusBar(
      alpha === 0 ? undefined : dimmedBackground(alpha),
      () => {
        state.running = false
        void sync()
      }
    )
  }
  const onToggle = () => void sync()
  document.addEventListener("toggle", onToggle, true)
  return () => {
    document.removeEventListener("toggle", onToggle, true)
    ticket++
    stop()
  }
}
