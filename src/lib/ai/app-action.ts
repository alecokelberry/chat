// The changeSettings tool: lets the model change an app setting in the browser that asked, in the same reply (docs/decisions.md, Dec 29).
// It runs here and sends the change over that one socket (`send`, from the agent); the browser checks it before applying.
// The result holds the old and new value so the thread can say what changed. Past ACTION_LIMIT calls it refuses; a closed socket is a failure, never a claimed change.
import { tool } from "ai"
import { z } from "zod"

import { THEMES, type AppAction, type Theme } from "@/lib/chat/app-action"

export const ACTION_LIMIT = 3

export type AppAsk = {
  /** The asking tab's theme as it was sent; null if it didn't say. */
  theme: Theme | null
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
