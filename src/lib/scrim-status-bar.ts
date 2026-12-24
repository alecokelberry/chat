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
    // The drawer's own backdrop is clear (it only catches taps, the page is pushed aside), so a backdrop counts only if it has a fill.
    const own =
      (el.dataset.slot ?? "").endsWith("-backdrop") &&
      !/rgba?\([^)]*,\s*0\)|transparent/.test(
        getComputedStyle(el).backgroundColor
      )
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

/** Keeps the bar dimmed with the scrims: dimmed once they've settled open, cleared as they start to close. Returns its cleanup. */
export function watchScrim() {
  if (!("standalone" in navigator)) return () => {}
  let applied = 0
  const state = { running: false, busy: () => state.running }
  let ticket = 0
  let stop = () => {}
  const sync = async () => {
    const mine = ++ticket
    if (state.running) return
    // Opening waits for the slide to settle (a nudge mid-slide would lift the popover out of it); closing clears the bar as the scrim begins to fade.
    if (!closing()) await settledMotion()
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
  // A theme change repaints the bar in the page color (preferences.tsx); under a scrim it needs the dimmed one again.
  const recolor = new MutationObserver(() => {
    applied = -1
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
