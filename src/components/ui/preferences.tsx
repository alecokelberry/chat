// Saved choices: ui-sdk's Preferences in localStorage. The color scheme and code wrap go on <html> as data attributes, set by an inline script before first paint.
// The status bar follows the theme through a cookie (src/lib/theme.ts), StatusBarColor and nudgeStatusBar (src/lib/status-bar.ts), and dims with the scrims (src/lib/scrim-status-bar.ts).
import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { CHAT_SORTS, type ChatSort } from "@/lib/chat/groups"
/* oxlint-disable no-restricted-imports -- preferences and storage have no entry of their own */
import {
  createColorScheme,
  createLocalStorage,
  createPointerKind,
  createPreference,
} from "@ui-sdk/core"
/* oxlint-enable no-restricted-imports */
import { Preferences, usePreference } from "@ui-sdk/react/preferences"
import { useShortcut } from "@ui-sdk/react/shortcuts"

import { nudgeStatusBar } from "@/lib/status-bar"
import { nextTheme, saveTheme, THEME_COLOR, themeCookie } from "@/lib/theme"

const STORAGE_KEY = "theme"

const THEME_COLOR_SCRIPT = `(() => {
  try {
    const colors = ${JSON.stringify(THEME_COLOR)}
    const cookies = ${JSON.stringify({
      light: themeCookie("light"),
      dark: themeCookie("dark"),
      system: themeCookie("system"),
    })}
    const saved = localStorage.getItem(${JSON.stringify(STORAGE_KEY)})
    if (cookies[saved]) document.cookie = cookies[saved]
    const color = colors[saved]
    if (!color) return
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = color
  } catch {}
})()`

const colorScheme = createColorScheme({
  storage: createLocalStorage(STORAGE_KEY),
  global: true,
  onValueChange: snapColors,
  onSystemValueChange: snapColors,
})

function snapColors() {
  const root = document.documentElement
  root.dataset.themeChanging = ""
  requestAnimationFrame(() =>
    requestAnimationFrame(() => delete root.dataset.themeChanging)
  )
}

const codeWrap = createPreference({
  values: ["scroll", "wrap"],
  defaultValue: "scroll",
  attribute: "data-code-wrap",
  storage: createLocalStorage("code-wrap"),
  global: true,
})

function useCodeWrap() {
  const { value } = usePreference(codeWrap)
  return [
    value === "wrap",
    (wrap: boolean) => codeWrap.set(wrap ? "wrap" : "scroll"),
  ] as const
}

function AppPreferences({ children }: { children: React.ReactNode }) {
  // The pre-paint script runs only with the page's CSP nonce (src/start.ts).
  const nonce = useRouter().options.ssr?.nonce
  return (
    <Preferences preferences={[colorScheme, codeWrap]} nonce={nonce}>
      <StatusBarColor />
      {children}
    </Preferences>
  )
}

/** Keeps the cookie and the theme-color metas (src/routes/__root.tsx) on the choice. Each tag is swapped for a fresh copy: the phone drawer puts back the old colors it found when it closes, undoing a theme picked inside it. */
function StatusBarColor() {
  const { value, resolved } = usePreference(colorScheme)
  React.useEffect(() => {
    if (value !== choiceShowing()) return
    saveTheme(value)
    pointMetasAt(value)
  }, [value])
  const shown = React.useRef<"light" | "dark" | null>(null)
  React.useEffect(() => {
    const showing = schemeShowing()
    shown.current ??= showing
    if (resolved !== showing || shown.current === resolved) return
    shown.current = resolved
    refreshSheetScrims()
    return nudgeStatusBar()
  }, [resolved])
  React.useEffect(() => {
    // navigator.standalone is iOS's alone.
    if (!("standalone" in navigator)) return
    let stop = () => {}
    let gone = false
    void import("@/lib/scrim-status-bar").then(({ watchScrim }) => {
      if (!gone) stop = watchScrim()
    })
    return () => {
      gone = true
      stop()
    }
  }, [])
  return null
}

/** ui-sdk copies a sheet's --sheet-backdrop onto its host as a plain color when it opens, so a theme switched with a sheet open would keep the old scrim strength. Each open sheet's copy is read again. */
function refreshSheetScrims() {
  for (const sheet of document.querySelectorAll<HTMLElement>(
    "[data-presentation=sheet]"
  )) {
    const host = sheet.parentElement
    if (host === null || host.style.getPropertyValue("--sheet-backdrop") === "")
      continue
    host.style.removeProperty("--sheet-backdrop")
    host.style.setProperty(
      "--sheet-backdrop",
      getComputedStyle(sheet).getPropertyValue("--sheet-backdrop")
    )
  }
}

function pointMetasAt(value: "light" | "dark" | "system") {
  const metas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]'
  )
  for (const meta of metas) {
    const own = meta.media.includes("dark") ? "dark" : "light"
    const content = THEME_COLOR[value === "system" ? own : value]
    if (meta.content === content) continue
    const fresh = document.createElement("meta")
    fresh.name = "theme-color"
    fresh.media = meta.media
    fresh.content = content
    meta.replaceWith(fresh)
  }
}

function choiceShowing() {
  return document.documentElement.dataset.colorScheme ?? "system"
}

function schemeShowing() {
  const scheme = choiceShowing()
  if (scheme === "light" || scheme === "dark") return scheme
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

function flipTheme() {
  const { resolved, system } = colorScheme.get()
  colorScheme.set(nextTheme(resolved === "dark" ? "dark" : "light", system))
}

function useToggleTheme() {
  return flipTheme
}

/** The light or dark showing now, for outside React (a send says it, an asked-for switch changes it). */
function shownTheme(): "light" | "dark" {
  return colorScheme.get().resolved === "dark" ? "dark" : "light"
}

function showTheme(next: "light" | "dark") {
  if (next !== shownTheme()) flipTheme()
}

/** The light or dark the page shows now, and a setter that flips only when asked for the other one. */
function useTheme() {
  const dark = usePreference(colorScheme).resolved === "dark"
  const toggle = useToggleTheme()
  return [
    dark ? "dark" : "light",
    (next: "light" | "dark") => {
      if (next !== (dark ? "dark" : "light")) toggle()
    },
  ] as const
}

function useIsDark() {
  return usePreference(colorScheme).resolved === "dark"
}

/** D flips the theme from anywhere signed in. An open menu takes D as type-ahead, so it holds the key. */
function useThemeShortcut() {
  const toggle = useToggleTheme()
  useShortcut("d", toggle, {
    description: "Switch light and dark",
    when: () =>
      document.querySelector('[role="dialog"], [role="menu"]') === null,
  })
}

// ui-sdk requires an attribute on every preference; these two are never passed to <Preferences>.
const chatsOpen = createPreference({
  values: ["open", "closed"],
  defaultValue: "open",
  attribute: "data-chats",
  storage: createLocalStorage("chats-open"),
})

const chatSort = createPreference({
  values: CHAT_SORTS,
  defaultValue: "updatedAt",
  attribute: "data-chat-sort",
  storage: createLocalStorage("chat-sort"),
})

function useChatsSection() {
  const open = usePreference(chatsOpen).value === "open"
  const sort = usePreference(chatSort).value
  return {
    open,
    setOpen: (next: boolean) => chatsOpen.set(next ? "open" : "closed"),
    sort,
    setSort: (next: ChatSort) => chatSort.set(next),
  }
}

const pointerKind = createPointerKind()

function useCoarsePointer() {
  return usePreference(pointerKind).pointer === "coarse"
}

export {
  AppPreferences,
  useCoarsePointer,
  useChatsSection,
  THEME_COLOR_SCRIPT,
  shownTheme,
  showTheme,
  useCodeWrap,
  useIsDark,
  useTheme,
  useThemeShortcut,
  useToggleTheme,
}
