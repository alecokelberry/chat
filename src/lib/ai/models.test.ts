import { fc, it } from "@fast-check/vitest"
import { expect, test } from "vitest"

import { lastTimeZone } from "@/lib/ai/models"

test("the model is told the question's time zone only if it's real (examples)", () => {
  const asked = (timeZone: unknown) => [
    { role: "user", metadata: { model: "super", timeZone } },
  ]
  expect(lastTimeZone(asked("America/Denver"))).toBe("America/Denver")
  expect(lastTimeZone(asked("Not/AZone"))).toBe("UTC")
  expect(lastTimeZone(asked(42))).toBe("UTC")
  expect(lastTimeZone([])).toBe("UTC")
})

it.prop([fc.anything()])(
  "whatever was saved, the zone told to the model is one Intl accepts",
  (timeZone) => {
    const zone = lastTimeZone([
      { role: "user", metadata: { model: "super", timeZone } },
    ])
    expect(
      () => new Intl.DateTimeFormat("en-US", { timeZone: zone })
    ).not.toThrow()
  }
)
