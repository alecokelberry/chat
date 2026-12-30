import { fc, it } from "@fast-check/vitest"
import { expect } from "vitest"

import { pickedChats, toggleId } from "@/lib/chat/selection"

const ids = fc.uniqueArray(fc.string({ minLength: 1, maxLength: 6 }), {
  maxLength: 20,
})

it.prop([ids, fc.string({ minLength: 1, maxLength: 6 })])(
  "toggling twice gives the same selection back",
  (ticked, id) => {
    const start = new Set(ticked)
    expect(toggleId(toggleId(start, id), id)).toEqual(start)
  }
)

it.prop([ids, fc.string({ minLength: 1, maxLength: 6 })])(
  "toggling flips exactly that id and leaves the input alone",
  (ticked, id) => {
    const start = new Set(ticked)
    const before = start.has(id)
    const next = toggleId(start, id)
    expect(next.has(id)).toBe(!before)
    expect(start.has(id)).toBe(before)
    expect(
      ticked.filter((other) => other !== id).every((other) => next.has(other))
    ).toBe(true)
  }
)

it.prop([ids, ids])(
  "picked chats are the listed ones that are ticked, in list order",
  (listed, ticked) => {
    const chats = listed.map((id) => ({ id }))
    const picked = pickedChats(chats, new Set(ticked))
    expect(picked.map(({ id }) => id)).toEqual(
      listed.filter((id) => ticked.includes(id))
    )
  }
)

it.prop([ids])("picks nothing when not selecting", (listed) => {
  expect(
    pickedChats(
      listed.map((id) => ({ id })),
      null
    )
  ).toEqual([])
})
