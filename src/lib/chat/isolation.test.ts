import { fc, it } from "@fast-check/vitest"
import type { UIMessage } from "ai"
import { expect } from "vitest"

import { searchMessages, syncChatIndex } from "@/lib/chat/message-index"
import {
  deleteChatRow,
  listChats,
  setFirstTitle,
  touchChat,
  updateChat,
} from "@/lib/chat/store"
import { testD1 } from "@/lib/chat/test-d1"
import { recordUsage, usageByModel } from "@/lib/chat/usage"

// The one rule that must never break: one account never reads or changes another's chats. Random runs of
// the store's calls by two accounts that share chat ids, checked after every step against a plain model.
// Each account's list and search must equal the model's, so a query that drops its owner filter shows up
// as the other account's change leaking into this one.

const accounts = ["u", "v"] as const
const ids = ["a", "b", "c"]
const words = ["alpha", "beta"]

const who = fc.constantFrom(...accounts)
const id = fc.constantFrom(...ids)
const op = fc.oneof(
  fc.record({ kind: fc.constant("touch"), who, id }),
  fc.record({
    kind: fc.constant("rename"),
    who,
    id,
    title: fc.constantFrom("One", "Two"),
  }),
  fc.record({
    kind: fc.constant("firstTitle"),
    who,
    id,
    title: fc.constantFrom("One", "Two"),
  }),
  fc.record({ kind: fc.constant("pin"), who, id, pinned: fc.boolean() }),
  fc.record({ kind: fc.constant("delete"), who, id }),
  fc.record({
    kind: fc.constant("send"),
    who,
    id,
    word: fc.constantFrom(...words),
  })
)

type ModelChat = { title: string | null; pinned: boolean; thread: string[] }
type Model = Record<string, Map<string, ModelChat>>

const message = (word: string, n: number): UIMessage => ({
  id: `m${n}`,
  role: "user",
  parts: [{ type: "text", text: word }],
})

const byId = <T extends { id: string }>(rows: T[]) =>
  rows.toSorted((a, b) => a.id.localeCompare(b.id))

/** An account's list and searches are exactly what the model holds for it. */
async function agrees(
  d1: D1Database,
  user: string,
  expected: Map<string, ModelChat> | undefined
) {
  const chats = [...(expected ?? [])].map(([id, { title, pinned }]) => ({
    id,
    title,
    pinned,
  }))
  const listed = await listChats(d1, user)
  expect(
    byId(listed.map(({ id, title, pinned }) => ({ id, title, pinned })))
  ).toEqual(byId(chats))
  // Pinned first, then the latest change first.
  for (const [index, next] of listed.slice(1).entries()) {
    const before = listed[index]
    if (before === undefined) continue
    expect(Number(before.pinned)).toBeGreaterThanOrEqual(Number(next.pinned))
    if (before.pinned === next.pinned)
      expect(before.updatedAt).toBeGreaterThanOrEqual(next.updatedAt)
  }
  for (const word of words) {
    const found = (await searchMessages(d1, user, word)).map((m) => ({
      id: m.id,
    }))
    const holding = [...(expected ?? [])]
      .filter(([, { thread }]) => thread.includes(word))
      .map(([id]) => ({ id }))
    expect(byId(found)).toEqual(byId(holding))
  }
}

type Step = typeof op extends fc.Arbitrary<infer T> ? T : never

/** Does one step to the store and to the model, and checks what the store says it did. */
async function apply(d1: D1Database, mine: Map<string, ModelChat>, step: Step) {
  const owner = { userId: step.who, id: step.id }
  const chat = mine.get(step.id)
  if (step.kind === "delete") {
    expect(await deleteChatRow(d1, owner)).toBe(chat !== undefined)
    mine.delete(step.id)
  } else if (step.kind === "touch" || step.kind === "send") {
    await touchChat(d1, owner)
    const kept = chat ?? newChat()
    mine.set(step.id, kept)
    if (step.kind === "send") {
      kept.thread.push(step.word)
      // The chat's whole message list, as the agent syncs it: the index follows it.
      const messages = kept.thread.map((word, n) => message(word, n))
      await syncChatIndex(d1, owner, messages, true)
    }
  } else await edit(d1, mine, owner, step)
}

async function edit(
  d1: D1Database,
  mine: Map<string, ModelChat>,
  owner: { userId: string; id: string },
  step: Extract<Step, { kind: "rename" | "pin" | "firstTitle" }>
) {
  const chat = mine.get(owner.id)
  if (step.kind === "firstTitle") {
    await setFirstTitle(d1, owner, step.title)
    if (chat !== undefined && chat.title === null)
      mine.set(owner.id, { ...chat, title: step.title })
    return
  }
  const fields =
    step.kind === "rename" ? { title: step.title } : { pinned: step.pinned }
  expect(await updateChat(d1, owner, fields)).toBe(chat !== undefined)
  if (chat !== undefined) mine.set(owner.id, { ...chat, ...fields })
}

const newChat = (): ModelChat => ({ title: null, pinned: false, thread: [] })

it.prop([fc.array(op, { maxLength: 40 })], { numRuns: 200 })(
  "an account's chats, list and search match the model whatever the other account does",
  async (steps) => {
    const { sqlite, d1 } = testD1()
    sqlite.exec("pragma foreign_keys = on")
    for (const user of accounts)
      sqlite.exec(
        `insert into user (id, name, email, emailVerified, createdAt, updatedAt) values ('${user}', 'U', '${user}@x', 0, 0, 0)`
      )
    const model: Model = { u: new Map(), v: new Map() }

    for (const step of steps) {
      await apply(d1, model[step.who] ?? new Map(), step)
      for (const user of accounts) await agrees(d1, user, model[user])
    }
  }
)

const reply = fc.record({
  who,
  model: fc.constantFrom("super", "ultra"),
  inputTokens: fc.nat({ max: 100_000 }),
  outputTokens: fc.nat({ max: 100_000 }),
})

it.prop([fc.array(reply, { maxLength: 30 })])(
  "usage per model sums each account's replies, with or without a chat row",
  async (replies) => {
    const { d1 } = testD1()
    // No chat or user rows: a private chat's reply has none, and usage is kept after a delete.
    for (const row of replies)
      await recordUsage(d1, { ...row, userId: row.who })
    for (const user of accounts) {
      const mine = replies.filter((row) => row.who === user)
      const expected = [...new Set(mine.map((row) => row.model))].map(
        (model) => {
          const rows = mine.filter((row) => row.model === model)
          return {
            model,
            replies: rows.length,
            tokens: rows.reduce(
              (total, row) => total + row.inputTokens + row.outputTokens,
              0
            ),
          }
        }
      )
      const got = await usageByModel(d1, user)
      expect(got.toSorted((a, b) => a.model.localeCompare(b.model))).toEqual(
        expected.toSorted((a, b) => a.model.localeCompare(b.model))
      )
    }
  }
)
