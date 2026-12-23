// Dims the iOS status bar with the scrims. watchScrim waits for an open sheet, drawer or dialog to settle (or shut), works out the page color under their scrims,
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
