// Saved choices: ui-sdk's Preferences in localStorage. The color scheme and code wrap go on <html> as data attributes, set by an inline script before first paint.
// The status bar follows the theme through a cookie (src/lib/theme.ts), StatusBarColor and nudgeStatusBar.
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
    return nudgeStatusBar()
  }, [resolved])
  return null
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

/** Makes iOS recolor the status bar from the new background: WebKit samples the top and bottom edges only when a fixed or sticky bar is added or removed,
 *  never while a top-layer popover shows, so one frame shows such a bar and lifts the open popovers out (liftOut). Returns its cleanup. */
function nudgeStatusBar() {
  let undo = () => {}
  let second = 0
  const first = requestAnimationFrame(() => {
    const strips = ["top:0", "bottom:0"].map((edge) => {
      const strip = document.createElement("div")
      strip.ariaHidden = "true"
      strip.dataset.slot = "status-bar-nudge"
      strip.style.cssText = `position:fixed;left:0;right:0;${edge};height:16px;background:var(--background);opacity:0.12;pointer-events:none;z-index:2147483647`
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

function useToggleTheme() {
  return () => {
    const { resolved, system } = colorScheme.get()
    colorScheme.set(nextTheme(resolved === "dark" ? "dark" : "light", system))
  }
}

function useIsDark() {
  return usePreference(colorScheme).resolved === "dark"
}

/** D flips the theme from anywhere signed in. An open menu takes D as type-ahead, so it holds the key, except the account menu (data-theme-menu). */
function useThemeShortcut() {
  const toggle = useToggleTheme()
  useShortcut("d", toggle, {
    description: "Switch light and dark",
    when: () =>
      document.querySelector(
        '[role="dialog"], [role="menu"]:not([data-theme-menu])'
      ) === null,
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
  useCodeWrap,
  useIsDark,
  useThemeShortcut,
  useToggleTheme,
}
