import { describe, expect, test } from "vitest"

import {
  appActionsOf,
  readAppAction,
  sentBody,
  themeSent,
} from "@/lib/chat/app-action"

const part = (over: Record<string, unknown>) => ({
  type: "tool-changeSettings",
  toolCallId: "1",
  input: { theme: "dark" },
  ...over,
})

describe("readAppAction", () => {
  test("accepts exactly what the agent sends", () => {
    expect(
      readAppAction('{"type":"app-action","setting":"theme","to":"dark"}')
    ).toEqual({ type: "app-action", setting: "theme", to: "dark" })
  })

  test.each([
    "chats-changed",
    "{",
    "[]",
    '{"type":"app-action","setting":"theme","to":"pink"}',
    '{"type":"app-action","setting":"font","to":"dark"}',
    '{"type":"other","setting":"theme","to":"dark"}',
  ])("ignores %s", (data) => {
    expect(readAppAction(data)).toBeNull()
  })

  test("ignores a message that isn't text", () => {
    expect(readAppAction(new ArrayBuffer(2))).toBeNull()
  })
})

test("the theme travels in the body and is checked on the way back", () => {
  expect(themeSent(sentBody("dark"))).toBe("dark")
  expect(themeSent({ theme: "blue" })).toBeNull()
  expect(themeSent(undefined)).toBeNull()
})

describe("appActionsOf", () => {
  const one = (over: Record<string, unknown>) =>
    appActionsOf({ parts: [part(over)] })

  test("a finished change shows from and to", () => {
    expect(
      one({
        state: "output-available",
        output: { setting: "theme", from: "light", to: "dark" },
      })
    ).toMatchObject([{ running: false, label: "Theme: light to dark" }])
  })

  test("a theme already set says so", () => {
    expect(
      one({
        state: "output-available",
        output: { setting: "theme", from: "dark", to: "dark" },
      })[0]?.label
    ).toBe("Theme: already dark")
  })

  test("running and failed", () => {
    expect(one({ state: "input-available" })).toMatchObject([
      { running: true, label: "Changing the theme…" },
    ])
    expect(
      one({ state: "output-error", errorText: "Not connected." })
    ).toMatchObject([
      {
        running: false,
        label: "Couldn't change the theme",
        detail: "Not connected.",
      },
    ])
  })

  test("a refused call and parts of other kinds show nothing", () => {
    expect(
      one({ state: "output-available", output: { refused: "no" } })
    ).toEqual([])
    expect(
      appActionsOf({ parts: [{ type: "text", text: "hi" }, null] })
    ).toEqual([])
  })

  test("a part with no running state, or a denied one, shows nothing", () => {
    expect(one({ state: "output-denied" })).toEqual([])
    expect(one({})).toEqual([])
  })

  test("a stored part with wrong fields shows nothing", () => {
    expect(
      one({ state: "output-available", output: { from: 3, to: "pink" } })
    ).toEqual([])
  })
})
