import { expect, test } from "vitest"
import { it, fc } from "@fast-check/vitest"

import { categoriesFor, STARTER_CATEGORIES } from "@/lib/budget/items"

test("the picker lists the starters, then the owner's own names in order", () => {
  expect(categoriesFor("in", ["Pets", "Gifts"])).toEqual([
    ...STARTER_CATEGORIES.in,
    "Gifts",
    "Pets",
  ])
})

test("a name that is a starter or a repeat, in any case, is listed once", () => {
  expect(categoriesFor("in", ["paycheck", "Gifts", "GIFTS"])).toEqual([
    ...STARTER_CATEGORIES.in,
    "Gifts",
  ])
})

it.prop([
  fc.array(fc.string({ minLength: 1, maxLength: 40 }), { maxLength: 30 }),
])(
  "the starters come first and no name repeats, whatever the owner used",
  (own) => {
    const list = categoriesFor("out", own)
    expect(list.slice(0, STARTER_CATEGORIES.out.length)).toEqual(
      STARTER_CATEGORIES.out
    )
    expect(new Set(list.map((name) => name.toLowerCase())).size).toBe(
      list.length
    )
    for (const name of own)
      expect(list.map((each) => each.toLowerCase())).toContain(
        name.toLowerCase()
      )
  }
)
