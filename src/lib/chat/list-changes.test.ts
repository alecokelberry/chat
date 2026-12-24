import { fc, it } from "@fast-check/vitest"
import { expect } from "vitest"

import {
  addChange,
  afterLoad,
  applyChanges,
  finishChange,
  type Patch,
  type Pending,
} from "@/lib/chat/list-changes"
import type { ChatSummary } from "@/lib/chat/store"

const serverOrder = (a: ChatSummary, b: ChatSummary) =>
  Number(b.pinned) - Number(a.pinned) ||
  b.updatedAt - a.updatedAt ||
  (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

const ids = ["a", "b"]
// Close times to tie on, and any in the range D1 stores.
const time = fc.oneof(
  fc.integer({ min: 0, max: 3 }),
  fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER })
)
const title = fc.constantFrom<string | null>(null, "One", "Two", "Three")

/** A list as the server sends it: in its order. */
const chatList = fc
  .uniqueArray(fc.constantFrom(...ids), { maxLength: ids.length })
  .chain((some) =>
    fc.tuple(
      ...some.map((id) =>
        fc.record({
          id: fc.constant(id),
          title,
          pinned: fc.boolean(),
          updatedAt: time,
          createdAt: fc.constant(0),
          preview: fc.constant(null),
        })
      )
    )
  )
  .map((list) => list.toSorted(serverOrder))

/** Chats "a" and "b", as the model starts. */
const startList = fc
  .tuple(
    ...ids.map((id) =>
      fc.record({
        id: fc.constant(id),
        title,
        pinned: fc.boolean(),
        updatedAt: time,
        createdAt: fc.constant(0),
        preview: fc.constant(null),
      })
    )
  )
  .map((list) => list.toSorted(serverOrder))

const patch = fc.oneof(
  fc.record({ id: fc.constantFrom(...ids), pinned: fc.boolean() }),
  fc.record({
    id: fc.constantFrom(...ids),
    title: fc.constantFrom("One", "Two", "Three"),
  })
)

it.prop([chatList, fc.array(patch, { maxLength: 8 })])(
  "the changed list is the loaded list, in the server's order",
  (loaded, patches) => {
    const pending = patches.reduce<Pending[]>(
      (all, one, seq) => addChange(all, one, seq),
      []
    )
    const shown = applyChanges(loaded, pending)
    // Minus nothing, plus nothing.
    expect(shown.map(({ id }) => id).toSorted()).toEqual(
      loaded.map(({ id }) => id).toSorted()
    )
    // Pins first, then latest activity, then id.
    expect(shown).toEqual(shown.toSorted(serverOrder))
    // A chat without a change is as loaded; one with a change has it.
    for (const chat of shown) {
      const mine = pending.filter(({ patch }) => patch.id === chat.id)
      const was = loaded.find(({ id }) => id === chat.id)
      if (was === undefined) throw new Error("a chat appeared")
      expect(chat).toEqual(
        mine.reduce<ChatSummary>(
          (chat, { patch }) => ({ ...chat, ...patch }),
          was
        )
      )
    }
  }
)

it.prop([chatList])("no changes leave the loaded list as it is", (loaded) => {
  expect(applyChanges(loaded, [])).toBe(loaded)
})

// The model: the owner changes chat "a" while its writes and the list's
// loads are in flight (one chat, or the pins and renames would rarely
// meet). The server applies writes in the order they were made. A load
// reads the server as it begins, the oldest list it could hold and the
// one that can do harm. TanStack Router's `invalidate` aborts a load still
// on its way when the next begins, so only the latest one to begin can
// land, but it can land while a write is still out, and a load that began
// before a write can land after the write was made. Each number picks one
// of the steps that can happen next.
const changes: Patch[] = [
  { id: "a", pinned: true },
  { id: "a", pinned: false },
  { id: "a", title: "One" },
  { id: "a", title: "Two" },
]

type Write = { seq: number; patch: Patch; applied: boolean; done: boolean }
type Load = { read: ChatSummary[] }
type Field = "pinned" | "title"
type World = {
  server: ChatSummary[]
  loaded: ChatSummary[]
  pending: Pending[]
  load: Load | null
  writes: Write[]
  /** The owner's latest value of each field they changed. */
  latest: Map<string, { id: string; field: Field; value: unknown }>
}

/** Runs the picks, checks after each that the screen shows the owner's
 *  latest value of every field they changed, then lets everything finish
 *  and checks the screen ends on the server's list. */
function run(start: ChatSummary[], picks: number[]) {
  const world: World = {
    server: start,
    loaded: start,
    pending: [],
    load: null,
    writes: [],
    latest: new Map(),
  }
  const apply = () => {
    const next = world.writes.find((write) => !write.applied)
    if (next === undefined) return
    world.writes = world.writes.map((write) =>
      write === next ? { ...write, applied: true } : write
    )
    world.server = world.server
      .map((chat) =>
        chat.id === next.patch.id ? { ...chat, ...next.patch } : chat
      )
      .toSorted(serverOrder)
  }
  // A load reads the server as it begins: the oldest list it could hold.
  const begin = () => {
    // The load on its way, if any, is dropped.
    world.load = { read: world.server }
  }
  // A write finishing makes the list load again, as the provider does.
  const finish = (done: Write) => {
    world.writes = world.writes.map((write) =>
      write === done ? { ...write, done: true } : write
    )
    world.pending = finishChange(world.pending, done.seq)
    begin()
  }
  const land = () => {
    if (world.load === null) return
    world.loaded = world.load.read
    world.pending = afterLoad(world.pending, world.loaded)
    world.load = null
  }
  const change = (patch: Patch) => {
    const seq = world.writes.length
    world.writes.push({ seq, patch, applied: false, done: false })
    world.pending = addChange(world.pending, patch, seq)
    if (patch.pinned !== undefined)
      world.latest.set(`${patch.id}:pinned`, {
        id: patch.id,
        field: "pinned",
        value: patch.pinned,
      })
    if (patch.title !== undefined)
      world.latest.set(`${patch.id}:title`, {
        id: patch.id,
        field: "title",
        value: patch.title,
      })
  }
  const check = () => {
    const shown = applyChanges(world.loaded, world.pending)
    for (const { id, field, value } of world.latest.values()) {
      const now = shown.find((chat) => chat.id === id)?.[field]
      // Only a miss reaches expect, which is slow in a loop this hot.
      if (now !== value) expect(now).toEqual(value)
    }
  }
  for (const pick of picks) {
    const next: (() => void)[] = [
      ...changes.map((patch) => () => change(patch)),
      ...(world.writes.some((write) => !write.applied) ? [apply] : []),
      ...world.writes
        .filter((write) => write.applied && !write.done)
        .map((write) => () => finish(write)),
      begin,
      ...(world.load === null ? [] : [land]),
    ]
    next[pick % next.length]?.()
    check()
  }
  // Everything finishes, and one more load reads the end.
  while (world.writes.some((write) => !write.applied)) apply()
  for (const write of world.writes.filter((write) => !write.done)) finish(write)
  begin()
  land()
  check()
  expect(world.pending).toEqual([])
  expect(applyChanges(world.loaded, world.pending)).toEqual(world.server)
}

it.prop([startList, fc.array(fc.nat(), { maxLength: 10 })], {
  numRuns: 30000,
})(
  "a change shows its value until the server's, and never an older one",
  (start, picks) => run(start, picks)
)
