import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { greeting, hourIn } from "./greeting"

const hour = fc.integer({ min: 0, max: 23 })
const word = fc.stringMatching(/^[^\s,]{1,20}$/)

describe("greeting", () => {
  it.prop([hour])("says exactly one greeting per hour", (h) => {
    const says = ["Good morning", "Good afternoon", "Good evening"].filter(
      (g) => greeting(h, "") === g
    )
    expect(says).toHaveLength(1)
  })

  test("changes at 5, 12 and 18", () => {
    expect(greeting(4, "")).toBe("Good evening")
    expect(greeting(5, "")).toBe("Good morning")
    expect(greeting(11, "")).toBe("Good morning")
    expect(greeting(12, "")).toBe("Good afternoon")
    expect(greeting(17, "")).toBe("Good afternoon")
    expect(greeting(18, "")).toBe("Good evening")
    expect(greeting(0, "")).toBe("Good evening")
  })

  it.prop([hour, word, fc.string({ unit: fc.constantFrom(" ", "\t", "x") })])(
    "adds the name's first word, whatever follows it",
    (h, first, rest) => {
      const bare = greeting(h, "")
      expect(greeting(h, `  ${first} ${rest}`)).toBe(`${bare}, ${first}`)
    }
  )

  it.prop([hour, fc.stringMatching(/^\s{0,5}$/)])(
    "is the bare greeting for a blank name",
    (h, blank) => {
      expect(greeting(h, blank)).toBe(greeting(h, ""))
      expect(greeting(h, blank)).not.toContain(",")
    }
  )

  it.prop([word])("says Hi when the hour isn't known", (name) => {
    expect(greeting(undefined, name)).toBe(`Hi, ${name}`)
    expect(greeting(undefined, "")).toBe("Hi")
  })
})

describe("hourIn", () => {
  test("reads the hour in the zone given", () => {
    const noon = new Date("2026-12-28T12:00:00Z")
    expect(hourIn("UTC", noon)).toBe(12)
    expect(hourIn("America/Denver", noon)).toBe(5)
    expect(hourIn("Asia/Tokyo", noon)).toBe(21)
  })

  test("is midnight as 0, never 24", () => {
    expect(hourIn("UTC", new Date("2026-12-28T00:30:00Z"))).toBe(0)
  })

  it.prop([fc.string()])(
    "gives nothing for a zone that doesn't exist",
    (rest) => {
      expect(hourIn(`! ${rest}`)).toBeUndefined()
    }
  )

  test("gives nothing without a zone", () => {
    expect(hourIn(undefined)).toBeUndefined()
  })
})
