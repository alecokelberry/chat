// An app action: what a reply's tool asks the browser that asked to do (switch the theme). The agent sends it as JSON over that one socket;
// the browser checks it again here before applying anything, and the asking tab's current theme travels with each send as `sentBody`, so a result can say what it was before.
import { field } from "@/lib/field"

export const THEMES = ["light", "dark"] as const
export type LightOrDark = (typeof THEMES)[number]

const isTheme = (value: unknown): value is LightOrDark =>
  THEMES.some((theme) => theme === value)

export type AppAction = {
  type: "app-action"
  setting: "theme"
  to: LightOrDark
}

export function readAppAction(data: unknown): AppAction | null {
  // Every streamed chunk passes here too, so look before parsing.
  if (typeof data !== "string" || !data.includes('"app-action"')) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(data)
  } catch {
    return null
  }
  const to = field(parsed, "to")
  if (
    field(parsed, "type") !== "app-action" ||
    field(parsed, "setting") !== "theme" ||
    !isTheme(to)
  )
    return null
  return { type: "app-action", setting: "theme", to }
}

/** What a send or Retry says about the tab, in the request body. */
export const sentBody = (theme: LightOrDark) => ({ theme })

/** The tab's theme from a request body, or null if it is missing or wrong. */
export const themeSent = (body: unknown): LightOrDark | null => {
  const theme = field(body, "theme")
  return isTheme(theme) ? theme : null
}

/** What the thread shows for a reply's app actions, read from its changeSettings tool parts (a chat's messages are data, so each field is checked). */
export type AppActionStep = {
  running: boolean
  label: string
  detail: string
}

const errorOf = (part: unknown) => {
  const text = field(part, "errorText")
  return typeof text === "string" && text !== ""
    ? text.slice(0, 200)
    : "The theme didn't change."
}

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function doneStep(output: unknown): AppActionStep[] {
  const from = field(output, "from")
  const to = field(output, "to")
  if (!isTheme(to)) return []
  if (from === to)
    return [
      {
        running: false,
        label: `Theme: already ${to}`,
        detail: `The theme was already ${to}.`,
      },
    ]
  if (!isTheme(from))
    return [
      {
        running: false,
        label: `Theme: ${cap(to)}`,
        detail: `Changed to ${to}.`,
      },
    ]
  return [
    {
      running: false,
      label: `Theme: ${from} to ${to}`,
      detail: `Changed from ${from} to ${to}. Ask for ${from} to put it back.`,
    },
  ]
}

function stepOf(part: unknown): AppActionStep[] {
  if (field(part, "type") !== "tool-changeSettings") return []
  const output = field(part, "output")
  if (field(output, "refused") !== undefined) return []
  const state = field(part, "state")
  if (state === "output-error")
    return [
      {
        running: false,
        label: "Couldn't change the theme",
        detail: errorOf(part),
      },
    ]
  if (state === "output-available") return doneStep(output)
  if (state === "input-streaming" || state === "input-available")
    return [{ running: true, label: "Changing the theme…", detail: "" }]
  return []
}

export const appActionsOf = (message: { parts: readonly unknown[] }) =>
  message.parts.flatMap(stepOf)
