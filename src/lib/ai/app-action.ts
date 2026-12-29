// The changeSettings tool: lets the model change an app setting in the browser that asked, in the same reply (docs/decisions.md, Dec 29).
// It runs here and sends the change over that one socket (`send`, from the agent); the browser checks it before applying.
// The result holds the old and new value so the thread can say what changed. Past ACTION_LIMIT calls it refuses; a closed socket is a failure, never a claimed change.
import { tool } from "ai"
import { z } from "zod"

import { THEMES, type AppAction, type LightOrDark } from "@/lib/chat/app-action"

export const ACTION_LIMIT = 3

export type AppAsk = {
  /** The asking tab's theme as it was sent; null if it didn't say. */
  theme: LightOrDark | null
  /** Sends to the asking socket; false when it is closed. */
  send: (action: AppAction) => boolean
}

export const changeSettings = (app: AppAsk) => {
  let left = ACTION_LIMIT
  let shown = app.theme
  return tool({
    description:
      "Change an app setting for the user, in the browser they are using now. Use it only when the user asks for that change. Today: the color theme.",
    inputSchema: z.object({
      theme: z.enum(THEMES).describe("The color theme to switch to"),
    }),
    execute: ({ theme }) => {
      if (left <= 0)
        return {
          refused: `That's the ${ACTION_LIMIT} changes this reply can make. Tell the user what's done.`,
        }
      left -= 1
      const from = shown
      if (from !== theme) {
        if (!app.send({ type: "app-action", setting: "theme", to: theme }))
          throw new Error(
            "This tab isn't connected, so the theme didn't change."
          )
        shown = theme
      }
      return { setting: "theme", from, to: theme }
    },
  })
}

const CLOSED: AppAsk = { theme: null, send: () => false }

const INSTRUCTION =
  "When the user asks to switch the app's theme to light or dark, do it with changeSettings, then say so in a few words. Never use it for anything the user didn't ask for."

/** Everything a reply needs from the app tools, in one place so a new one is added here only: the tools, the model steps they may add, their instruction lines, and which are still offered after the steps so far. A chat with no `app` (Private) gets none: leaving the page by accident would end it. */
export function appTools(app: AppAsk | undefined) {
  return {
    // Defined for a private chat too, but never active there (`left`), so the model isn't shown it.
    tools: { changeSettings: changeSettings(app ?? CLOSED) },
    steps: app === undefined ? 0 : ACTION_LIMIT,
    instructions: app === undefined ? [] : [INSTRUCTION],
    left: (used: (name: string) => number) =>
      app === undefined || used("changeSettings") >= ACTION_LIMIT
        ? []
        : ["changeSettings" as const],
  }
}
