import { fc, it } from "@fast-check/vitest"
import { expect, test } from "vitest"

import {
  LIBRARY_PAGE,
  mergePage,
  type LibraryItem,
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

const page = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => item(from - i))

test("a short first page is the whole list, so what it left out is gone", () => {
  expect(mergePage([item(3)], [item(3), item(2), item(1)])).toEqual([item(3)])
})

test("a refresh keeps the pages scrolled to past a full first page", () => {
  const had = page(200, 150)
  const first = page(201, LIBRARY_PAGE)
  const merged = mergePage(first, had)
  expect(merged).toHaveLength(LIBRARY_PAGE + 150 - LIBRARY_PAGE + 1)
  expect(merged.slice(0, LIBRARY_PAGE)).toEqual(first)
})

it.prop([fc.integer({ min: 0, max: 200 }), fc.integer({ min: 0, max: 200 })])(
  "the merge starts with the first page, repeats nothing and stays in order",
  (loaded, shift) => {
    const had = page(1000, loaded)
    const first = page(1000 + (shift % 7), LIBRARY_PAGE)
    const merged = mergePage(first, had)
    expect(merged.slice(0, first.length)).toEqual(first)
    expect(new Set(merged.map((entry) => entry.seq)).size).toBe(merged.length)
    const seqs = merged.map((entry) => entry.seq)
    expect(seqs).toEqual(seqs.toSorted((a, b) => b - a))
  }
)
