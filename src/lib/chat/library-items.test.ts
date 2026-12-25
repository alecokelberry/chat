import { fc, it } from "@fast-check/vitest"
import { expect, test } from "vitest"

import {
  LIBRARY_ORDERS,
  LIBRARY_PAGE,
  mergePage,
  type LibraryItem,
  type LibraryOrder,
} from "@/lib/chat/library-items"

const item = (seq: number, at = seq): LibraryItem => ({
  seq,
  at,
  chatId: "c",
  messageId: "m",
  part: 0,
  name: `f${seq}`,
  kind: "image",
  size: 1,
})

const page = (from: number, count: number, order: LibraryOrder) =>
  Array.from({ length: count }, (_, i) =>
    item(order === "newest" ? from - i : from + i)
  )

test("a short first page is the whole list, so what it left out is gone", () => {
  expect(mergePage([item(3)], [item(3), item(2), item(1)], "newest")).toEqual([
    item(3),
  ])
})

test("a refresh keeps the pages scrolled to past a full first page", () => {
  const had = page(200, 150, "newest")
  const first = page(201, LIBRARY_PAGE, "newest")
  const merged = mergePage(first, had, "newest")
  expect(merged).toHaveLength(LIBRARY_PAGE + 150 - LIBRARY_PAGE + 1)
  expect(merged.slice(0, LIBRARY_PAGE)).toEqual(first)
})

it.prop([
  fc.constantFrom(...LIBRARY_ORDERS),
  fc.integer({ min: 0, max: 200 }),
  fc.integer({ min: 0, max: 200 }),
])(
  "the merge starts with the first page, repeats nothing and stays in order",
  (order, loaded, shift) => {
    const had = page(order === "newest" ? 1000 : 1, loaded, order)
    const first = page(
      order === "newest" ? 1000 + (shift % 7) : 1 - (shift % 7) + 7,
      LIBRARY_PAGE,
      order
    )
    const merged = mergePage(first, had, order)
    expect(merged.slice(0, first.length)).toEqual(first)
    expect(new Set(merged.map((entry) => entry.seq)).size).toBe(merged.length)
    const seqs = merged.map((entry) => entry.seq)
    const sorted = seqs.toSorted((a, b) => (order === "newest" ? b - a : a - b))
    expect(seqs).toEqual(sorted)
  }
)
