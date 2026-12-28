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

const asked = (timeZone: unknown) => [
  { role: "user", metadata: { model: "super", timeZone } },
]

it.prop([fc.constantFrom(...Intl.supportedValuesOf("timeZone"))])(
  "a real zone comes back as it was saved",
  (zone) => {
    expect(lastTimeZone(asked(zone))).toBe(zone)
  }
)

it.prop([fc.oneof(fc.anything(), fc.string({ minLength: 65 }))])(
  "whatever was saved, the zone told to the model is one Intl accepts",
  (timeZone) => {
    const zone = lastTimeZone(asked(timeZone))
    expect(
      () => new Intl.DateTimeFormat("en-US", { timeZone: zone })
    ).not.toThrow()
  }
)

it.prop([fc.string({ minLength: 65 })])(
  "a zone name over 64 characters is UTC",
  (zone) => {
    expect(lastTimeZone(asked(zone))).toBe("UTC")
  }
)
