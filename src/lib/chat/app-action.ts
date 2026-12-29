// An app action: what a reply's tool asks the browser that asked to do (switch the theme). The agent sends it as JSON over that one socket;
// the browser checks it again here before applying anything, and the asking tab's current theme travels with each send as `sentBody`, so a result can say what it was before.
import { field } from "@/lib/field"

export const THEMES = ["light", "dark"] as const
export type Theme = (typeof THEMES)[number]

const isTheme = (value: unknown): value is Theme =>
  value === "light" || value === "dark"

export type AppAction = { type: "app-action"; setting: "theme"; to: Theme }

export function readAppAction(data: unknown): AppAction | null {
  if (typeof data !== "string" || !data.startsWith("{")) return null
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
export const sentBody = (theme: Theme) => ({ theme })

/** The tab's theme from a request body, or null if it is missing or wrong. */
export const themeSent = (body: unknown): Theme | null => {
  const theme = field(body, "theme")
  return isTheme(theme) ? theme : null
}

/** What the thread shows for a reply's app actions, read from its changeSettings tool parts (a chat's messages are data, so each field is checked). */
export type AppActionStep = {
  running: boolean
  label: string
  detail: string
}

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function appActionsOf(message: {
  parts: readonly unknown[]
}): AppActionStep[] {
  return message.parts.flatMap((part): AppActionStep[] => {
    if (field(part, "type") !== "tool-changeSettings") return []
    const output = field(part, "output")
    if (field(output, "refused") !== undefined) return []
    const state = field(part, "state")
    if (state === "output-error")
      return [
        {
          running: false,
          label: "Couldn't change the theme",
          detail:
            typeof field(part, "errorText") === "string"
              ? String(field(part, "errorText")).slice(0, 200)
              : "The theme didn't change.",
        },
      ]
    if (state === "output-available") {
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
      return [
        {
          running: false,
          label: isTheme(from)
            ? `Theme: ${from} to ${to}`
            : `Theme: ${cap(to)}`,
          detail: isTheme(from)
            ? `Changed from ${from} to ${to}. Ask for ${from} to put it back.`
            : `Changed to ${to}.`,
        },
      ]
    }
    return [{ running: true, label: "Changing the theme…", detail: "" }]
  })
}
