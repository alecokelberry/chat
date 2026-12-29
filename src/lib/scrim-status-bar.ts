// Dims the iOS status bar with the scrims. watchScrim dims once an open sheet, drawer or dialog has settled, and clears as it starts to close; it works out the page color under their scrims,
// and calls nudgeStatusBar (status-bar.ts) with it. iOS alone, and loaded only there, so other browsers never download it.
import { backdropFill, nudgeStatusBar } from "@/lib/status-bar"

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

const ENDING = "data-ending-style"

/** The phone drawer's fill, once it is open and not on its way out. The bar is one color across the whole width, so under an open drawer it takes the drawer's fill (the drawer is most of the width), not the page's, or a strip of page color shows above the drawer. A full-screen sheet over the drawer hides it, and the bar keeps the page color. */
function drawerFill() {
  const screen = document.querySelector(
    '[data-presentation="sheet"][data-screen]'
  )
  if (screen !== null && !screen.hasAttribute(ENDING)) return undefined
  const open = [
    ...document.querySelectorAll<HTMLElement>(":popover-open"),
  ].some(
    (el) =>
      !leaving(el) &&
      (el.dataset.slot === "drawer-viewport" ||
        el.querySelector('[data-slot="drawer-content"]') !== null)
  )
  if (!open) return undefined
  const { r, g, b } = resolved("--background")
  return `rgb(${r} ${g} ${b})`
}

/** Whether a popover (or a part of it) is on its way out: ui-sdk sets data-ending-style as the scrim starts to fade. */
const leaving = (el: HTMLElement) =>
  el.hasAttribute(ENDING) || el.querySelector(`[${ENDING}]`) !== null

/** The share of the page the scrims dim: each dimming popover (a backdrop of its own, or a ::backdrop) adds its layer, so a sheet over the drawer dims twice. One that has begun to close no longer counts. */
function scrimAlpha() {
  // A full-screen sheet (Search) hides the page and every scrim under it, and the bar keeps the page color the whole time it is open, even under its own menus, which render inside it. Its own ending style (not a menu's, which its viewport would also show) means it is closing.
  const screen = document.querySelector(
    '[data-presentation="sheet"][data-screen]'
  )
  if (screen !== null && !screen.hasAttribute(ENDING)) return 0
  const layer = resolved("--overlay").a
  let clear = 1
  for (const el of document.querySelectorAll<HTMLElement>(":popover-open")) {
    if (leaving(el)) continue
    // The phone drawer's backdrop is clear (it only catches taps, the page is pushed aside), so it marks itself data-clear and adds no layer.
    const own =
      (el.dataset.slot ?? "").endsWith("-backdrop") && !("clear" in el.dataset)
    if (own || backdropFill(el) !== null) clear *= 1 - layer
  }
  return 1 - clear
}

const closing = () =>
  [...document.querySelectorAll<HTMLElement>(":popover-open")].some(leaving)

// A sheet's own slide is a paused animation scrubbed by its progress (it never finishes by itself), so only running ones are waited for.
const settledMotion = () =>
  Promise.allSettled(
    document
      .getAnimations()
      .filter(
        (a) =>
          a.timeline === document.timeline &&
          a.playState === "running" &&
          a.effect?.getComputedTiming().endTime !== Infinity
      )
      .map((a) => a.finished)
  ).then(
    () => new Promise<void>((frame) => requestAnimationFrame(() => frame()))
  )

/** The bar's color now (undefined: the page's), a key that changes with it, and whether it is the drawer's fill. */
function barNow() {
  const alpha = Number(scrimAlpha().toFixed(3))
  const color = alpha === 0 ? drawerFill() : dimmedBackground(alpha)
  // A nudge lifts the popovers out and puts them back, and iOS looks at the bar again as the drawer is removed: a nudge made while one is still leaving is done again once it is gone, or the bar keeps the drawer's fill under the Search screen that opened over it.
  return {
    color,
    key: `${alpha}${color ?? ""}${closing() ? "!" : ""}`,
    drawer: alpha === 0 && color !== undefined,
  }
}

/** Keeps the bar dimmed with the scrims: dimmed once they've settled open, cleared as they start to close. Returns its cleanup. */
export function watchScrim() {
  if (!("standalone" in navigator)) return () => {}
  let applied = "0"
  const state = { running: false, busy: () => state.running }
  let ticket = 0
  let stop = () => {}
  const sync = async (again = false) => {
    const mine = ++ticket
    if (state.running) return
    // Opening waits for the slide to settle (a nudge mid-slide would lift the popover out of it); closing clears the bar as the scrim begins to fade.
    if (!closing()) await settledMotion()
    if (mine !== ticket || state.busy()) return
    const { color, key, drawer } = barNow()
    // Search's sheet can mount a frame after its popover opens, with nothing to wait for and no event after it: look again once, so a drawer fill kept just before it doesn't stay.
    if (drawer && !again) setTimeout(() => void sync(true), 250)
    if (key === applied) return
    applied = key
    state.running = true
    stop = nudgeStatusBar(color, () => {
      state.running = false
      void sync()
    })
  }
  const onToggle = () => void sync()
  // A theme change repaints the bar in the page color (preferences.tsx); under a scrim it needs the dimmed one again.
  const recolor = new MutationObserver(() => {
    applied = ""
    onToggle()
  })
  recolor.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-color-scheme"],
  })
  document.addEventListener("toggle", onToggle, true)
  const leave = new MutationObserver(onToggle)
  leave.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: [ENDING],
  })
  return () => {
    document.removeEventListener("toggle", onToggle, true)
    leave.disconnect()
    recolor.disconnect()
    ticket++
    stop()
  }
}
