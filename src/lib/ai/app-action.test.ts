import { describe, expect, test } from "vitest"

import {
  ACTION_LIMIT,
  appTools,
  changeSettings,
  type AppAsk,
} from "@/lib/ai/app-action"
import type { AppAction } from "@/lib/chat/app-action"

const toolFor = (app: AppAsk) => {
  const changing = changeSettings(app)
  return async (theme: "light" | "dark") =>
    changing.execute({ theme }, { toolCallId: "t", messages: [], context: {} })
}

function asking(theme: AppAsk["theme"], open = true) {
  const sent: AppAction[] = []
  const app: AppAsk = {
    theme,
    send: (action) => {
      if (open) sent.push(action)
      return open
    },
  }
  return { app, sent }
}

describe("changeSettings", () => {
  test("sends the change to the asking socket and reports old and new", async () => {
    const { app, sent } = asking("light")
    expect(await toolFor(app)("dark")).toEqual({
      setting: "theme",
      from: "light",
      to: "dark",
    })
    expect(sent).toEqual([{ type: "app-action", setting: "theme", to: "dark" }])
  })

  test("sends nothing when the theme already is the one asked for", async () => {
    const { app, sent } = asking("dark")
    expect(await toolFor(app)("dark")).toEqual({
      setting: "theme",
      from: "dark",
      to: "dark",
    })
    expect(sent).toEqual([])
  })

  test("sends when the tab never said its theme", async () => {
    const { app, sent } = asking(null)
    expect(await toolFor(app)("dark")).toMatchObject({ from: null, to: "dark" })
    expect(sent).toHaveLength(1)
  })

  test("fails, rather than claiming a change, when the socket is closed", async () => {
    const { app } = asking("light", false)
    await expect(toolFor(app)("dark")).rejects.toThrow(/didn't change/)
  })

  test("remembers the new theme within a reply", async () => {
    const { app } = asking("light")
    const run = toolFor(app)
    await run("dark")
    expect(await run("light")).toMatchObject({ from: "dark", to: "light" })
  })

  test(`refuses past ${ACTION_LIMIT} actions a reply`, async () => {
    const { app, sent } = asking("light")
    const run = toolFor(app)
    for (let i = 0; i < ACTION_LIMIT; i++) await run(i % 2 ? "light" : "dark")
    expect(await run("dark")).toHaveProperty("refused")
    expect(sent).toHaveLength(ACTION_LIMIT)
  })
})

describe("appTools", () => {
  const none = () => 0
  const CLOSED = asking(null, false).app

  test("a saved chat is offered the tool, with its step and instruction", () => {
    const { app } = asking("light")
    const offered = appTools(app)
    expect(Object.keys(offered.tools)).toEqual(["changeSettings"])
    expect(offered.steps).toBe(ACTION_LIMIT)
    expect(offered.instructions).toHaveLength(1)
    expect(offered.left(none)).toEqual(["changeSettings"])
  })

  test("a private chat is offered nothing, and the tool fails if called", async () => {
    const offered = appTools(undefined)
    expect(offered.steps).toBe(0)
    expect(offered.instructions).toEqual([])
    expect(offered.left(none)).toEqual([])
    await expect(toolFor(CLOSED)("dark")).rejects.toThrow(/didn't change/)
  })

  test("the tool is withdrawn once its limit is used", () => {
    const { app } = asking("light")
    const used = (name: string) =>
      name === "changeSettings" ? ACTION_LIMIT : 0
    expect(appTools(app).left(used)).toEqual([])
  })
})
