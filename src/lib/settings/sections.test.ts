import { expect, test } from "vitest"

import { isSectionId, SECTIONS } from "@/lib/settings/sections"

test("names every group once, in the page's order", () => {
  expect(SECTIONS.map((section) => section.label)).toEqual([
    "Appearance",
    "Chats",
    "Usage",
  ])
})

test("knows its own ids and nothing else", () => {
  for (const section of SECTIONS) expect(isSectionId(section.id)).toBe(true)
  expect(isSectionId("account")).toBe(false)
  expect(isSectionId(undefined)).toBe(false)
})
