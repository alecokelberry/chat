// The saved theme (light, dark or system) mirrored into a cookie so the server writes the right theme-color:
// iOS's Home Screen app reads it at launch, so a script fixing it afterwards is too late. The choice itself
// lives in localStorage; ACCENT_SCRIPT, the accent's pre-paint script, is here to keep accent.ts out of first load.
import { createIsomorphicFn } from "@tanstack/react-start"
import { getRequestHeader } from "@tanstack/react-start/server"

type Theme = "light" | "dark" | "system"

export const THEME_COLOR = { light: "#f9f8f7", dark: "#1e1d1d" } as const

export function nextTheme(
  showing: "light" | "dark",
  device: "light" | "dark" | "unknown"
): Theme {
  const next = showing === "dark" ? "light" : "dark"
  return next === device ? "system" : next
}

const COOKIE = "theme"
const SAVED = new RegExp(`(?:^|;\\s*)${COOKIE}=(light|dark)(?:;|$)`)

function parse(cookie: string): Theme {
  const match = SAVED.exec(cookie)?.[1]
  return match === "light" || match === "dark" ? match : "system"
}

export const savedTheme = createIsomorphicFn()
  .server(() => parse(getRequestHeader("cookie") ?? ""))
  .client(() => parse(document.cookie))

export function themeCookie(theme: string) {
  return `${COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`
}

export function saveTheme(theme: Theme) {
  // oxlint-disable-next-line unicorn/no-document-cookie -- one value; the Cookie Store API isn't in Safari before 18.4
  document.cookie = themeCookie(theme)
}

export const ACCENT_KEY = "accent"

export const ACCENT_SCRIPT = `(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(${JSON.stringify(ACCENT_KEY)}) || "null")
    const hex = /^#[0-9a-f]{6}$/
    if (!saved || !hex.test(saved.light) || !hex.test(saved.dark)) return
    const style = document.documentElement.style
    style.setProperty("--accent-light", saved.light)
    style.setProperty("--accent-dark", saved.dark)
  } catch {}
})()`
