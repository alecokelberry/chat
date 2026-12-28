// The accent color (the `send` token): a preset or any picked color becomes a light/dark pair
// readable under the send button's ink (WCAG 1.4.11, 3:1), saved in this browser and
// applied before first paint by ACCENT_SCRIPT (src/lib/theme.ts).
import {
  clampChroma,
  formatHex,
  modeLrgb,
  modeOklab,
  modeOklch,
  modeRgb,
  useMode as registerMode,
  wcagContrast,
  type Oklch,
} from "culori/fn"
import * as z from "zod/mini"

import { ACCENT_KEY } from "@/lib/theme"

// culori/fn loads only the color spaces used; its `useMode` isn't a React hook, so it's renamed.
registerMode(modeRgb)
registerMode(modeLrgb)
registerMode(modeOklab)
const oklch = registerMode(modeOklch)

export const INK = { light: "#fefefc", dark: "#1e1d1d" } as const

const MIN_CONTRAST = 3

export const PRESETS = [
  { name: "Pink", light: "#ec4899", dark: "#f15aa6" },
  { name: "Red", light: "#e5484d", dark: "#ff6369" },
  { name: "Orange", light: "#e5590a", dark: "#ff8b3e" },
  { name: "Green", light: "#1f9d55", dark: "#3dd68c" },
  { name: "Teal", light: "#0d9488", dark: "#2dd4bf" },
  { name: "Blue", light: "#2f7bf5", dark: "#5c9dff" },
  { name: "Indigo", light: "#6366f1", dark: "#8b8dff" },
  { name: "Purple", light: "#9b51e0", dark: "#bf7af0" },
] as const

export const DEFAULT_ACCENT = PRESETS[0].light

type Scheme = keyof typeof INK
export type AccentColors = Record<Scheme, string>

export function accentColors(pick: string): AccentColors {
  const preset = PRESETS.find((p) => p.light === pick.toLowerCase())
  if (preset) return { light: preset.light, dark: preset.dark }
  return { light: readable(pick, "light"), dark: readable(pick, "dark") }
}

function readable(color: string, scheme: Scheme): string {
  const start = oklch(color)
  if (!start) return PRESETS[0][scheme]
  const at = (l: number) =>
    formatHex(clampChroma({ ...start, l } satisfies Oklch, "oklch"))
  // Stryker disable next-line EqualityOperator: a contrast of exactly 3 needs a color landing on the line to the last digit
  const reads = (hex: string) => wcagContrast(hex, INK[scheme]) >= MIN_CONTRAST
  const own = at(start.l)
  // Stryker disable next-line ConditionalExpression: skipping this, the search below still ends on the same hex, as it closes in on the readable start
  if (reads(own)) return own
  let [near, far] = scheme === "light" ? [start.l, 0] : [start.l, 1]
  // Stryker disable next-line EqualityOperator: a 25th halving moves the color less than a hex digit can show
  for (let step = 0; step < 24; step++) {
    const middle = (near + far) / 2
    if (reads(at(middle))) far = middle
    else near = middle
  }
  return at(far)
}

// Skips zod's eval probe, which the page's policy reports on every load.
z.config({ jitless: true })
const hex = z.string().check(z.regex(/^#[0-9a-f]{6}$/))
const Saved = z.object({ pick: hex, light: hex, dark: hex })

export type SavedAccent = z.infer<typeof Saved>

export function savedAccent(text: string | null): SavedAccent | null {
  try {
    // Stryker disable next-line StringLiteral: any text JSON.parse refuses ends in the same null
    return Saved.parse(JSON.parse(text ?? ""))
  } catch {
    return null
  }
}

export function saveAccent(color: string) {
  const pick = color.toLowerCase()
  const colors = accentColors(pick)
  const isDefault = pick === DEFAULT_ACCENT
  try {
    if (isDefault) localStorage.removeItem(ACCENT_KEY)
    else localStorage.setItem(ACCENT_KEY, JSON.stringify({ pick, ...colors }))
  } catch {
    // Private mode or full storage: it still applies for this visit.
  }
  applyAccent(isDefault ? null : colors)
}

export function applyAccent(colors: AccentColors | null) {
  const style = document.documentElement.style
  for (const scheme of ["light", "dark"] as const) {
    if (colors) style.setProperty(`--accent-${scheme}`, colors[scheme])
    else style.removeProperty(`--accent-${scheme}`)
  }
}
