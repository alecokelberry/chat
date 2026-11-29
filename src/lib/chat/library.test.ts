import { fc, it } from "@fast-check/vitest"
import type { UIMessage } from "ai"
import { drizzle } from "drizzle-orm/sqlite-proxy"
import { beforeEach, expect, test } from "vitest"

import {
  attachmentsOf,
  listAttachments,
  type AttachmentRow,
} from "@/lib/chat/library"
import {
  downloadName,
  LIBRARY_PAGE,
  stepAround,
  type LibraryQuery,
} from "@/lib/chat/library-items"
import { syncChatIndex } from "@/lib/chat/message-index"
import { unindexedChats } from "@/lib/chat/store"
import { testD1 } from "@/lib/chat/test-d1"

// Runs against a real SQLite (D1 is SQLite) with the app's migrations, via test-d1.ts.
let sqlite: ReturnType<typeof testD1>["sqlite"]
let d1: D1Database
let isInput: ReturnType<typeof testD1>["isInput"]

beforeEach(() => {
  ;({ sqlite, d1, isInput } = testD1())
  sqlite.exec(
    "insert into user (id, name, email, emailVerified, createdAt, updatedAt) values ('u', 'U', 'u@x', 0, 0, 0)"
  )
  sqlite.exec(
    "insert into chat (userId, id, createdAt, updatedAt) values ('u', 'c', 1000, 1000)"
  )
})

const index = (messages: UIMessage[], whole = true) =>
  syncChatIndex(d1, { userId: "u", id: "c" }, messages, whole)

const rows = () =>
  sqlite
    .prepare(
      "select seq, messageId, part, name, kind, size, at from attachment order by seq"
    )
    .all()

const image = (filename: string, base64 = "AAAA") =>
  ({
    type: "file",
    mediaType: "image/jpeg",
    filename,
    url: `data:image/jpeg;base64,${base64}`,
  }) as const

const doc = (name: string, mediaType = "application/pdf") =>
  ({
    type: "data-document",
    data: { name, mediaType, text: "hello", cut: false },
  }) as const

const question = (id: string, parts: UIMessage["parts"]): UIMessage => ({
  id,
  role: "user",
  parts,
})

const reply = (id: string, started?: number): UIMessage => ({
  id,
  role: "assistant",
  metadata: started === undefined ? undefined : { started },
  parts: [{ type: "text", text: "Sure" }],
})

test("a question's images and documents become rows, timed by its reply", async () => {
  await index([
    question("q1", [
      { type: "text", text: "Look" },
      image("trail.jpg"),
      doc("plan.pdf"),
      doc("notes.md", "text/markdown"),
    ]),
    reply("r1", 5000),
  ])
  expect(rows()).toMatchObject([
    { messageId: "q1", part: 1, name: "trail.jpg", kind: "image", size: 3 },
    { messageId: "q1", part: 2, name: "plan.pdf", kind: "pdf", size: 5 },
    { messageId: "q1", part: 3, name: "notes.md", kind: "text", at: 5000 },
  ])
})

test("a question with no reply time takes the chat's start", async () => {
  await index([question("q1", [image("a.jpg")])])
  expect(rows()).toMatchObject([{ at: 1000 }])
})

test("a turn's indexing keeps an earlier question's rows", async () => {
  const chat = [
    question("q1", [image("a.jpg")]),
    reply("r1", 5000),
    question("q2", [image("b.jpg")]),
    reply("r2", 6000),
  ]
  await index(chat)
  const [first] = rows()
  await index(chat, false)
  expect(rows().filter((row) => row.messageId === "q1")).toEqual([first])
})

test("a file swapped for one of the same name, kind and size gets a new address", async () => {
  await index([question("q1", [image("a.jpg", "AAAA")]), reply("r1", 5000)])
  const [first] = rows()
  await index(
    [question("q1", [image("a.jpg", "BBBB")]), reply("r2", 6000)],
    false
  )
  expect(rows()).toHaveLength(1)
  expect(rows()[0]?.seq).not.toBe(first?.seq)
})

test("an edit that swaps a file replaces its row; a removed one goes", async () => {
  await index([
    question("q1", [image("a.jpg"), image("b.jpg")]),
    reply("r1", 5000),
  ])
  const [first] = rows()
  const edited = question("q1", [image("a.jpg", "BBBBBBBB")])
  await index([edited, reply("r2", 6000)], false)
  const after = rows()
  expect(after).toHaveLength(1)
  expect(after[0]).toMatchObject({ name: "a.jpg", size: 6 })
  expect(after[0]?.seq).not.toBe(first?.seq)
})

// A small pool, so an edit often swaps a file for one of the same name,
// kind and size (a typo fixed), the case a bigger spread would rarely hit.
const poolPart = fc.constantFrom(
  image("a.jpg", "AAAA"),
  image("a.jpg", "BBBB"),
  image("b.jpg", "AAAA"),
  doc("a.pdf"),
  doc("a.pdf", "text/markdown")
)

it.prop([
  fc.array(poolPart, { maxLength: 3 }),
  fc.array(
    fc.record({
      parts: fc.array(poolPart, { maxLength: 3 }),
      whole: fc.boolean(),
    }),
    { minLength: 1, maxLength: 5 }
  ),
])(
  "through any run of edits, an edited question's files get new addresses and an earlier question's keep theirs",
  async (first, edits) => {
    const kept = question("q1", [image("keep.jpg")])
    await index([kept, reply("r1", 1), question("q2", first), reply("r2", 2)])
    const seqs = (messageId: string) =>
      rows()
        .filter((row) => row.messageId === messageId)
        .map((row) => row.seq)
    const keptSeqs = seqs("q1")
    for (const [at, { parts, whole }] of edits.entries()) {
      const before = seqs("q2")
      // An edit drops what followed the question and re-sends it.
      await index(
        [kept, reply("r1", 1), question("q2", parts), reply(`e${at}`, 3 + at)],
        whole
      )
      expect(seqs("q1")).toEqual(keptSeqs)
      for (const seq of before) expect(seqs("q2")).not.toContain(seq)
    }
  }
)

test("a whole index keeps the rows of earlier questions that still match", async () => {
  const chat = [
    question("q1", [image("a.jpg")]),
    reply("r1", 5000),
    question("q2", [image("b.jpg")]),
    reply("r2", 6000),
  ]
  await index(chat, true)
  const [first] = rows()
  await index(chat, true)
  expect(rows().filter((row) => row.messageId === "q1")).toEqual([first])
})

test("a message the chat no longer holds loses its rows", async () => {
  await index([
    question("q1", [image("a.jpg")]),
    question("q2", [image("b.jpg")]),
  ])
  await index([question("q2", [image("b.jpg")])])
  expect(rows()).toMatchObject([{ messageId: "q2" }])
})

test("deleting the chat deletes its rows", async () => {
  sqlite.exec("pragma foreign_keys = on")
  await index([question("q1", [image("a.jpg")])])
  sqlite.exec("delete from chat where id = 'c'")
  expect(rows()).toEqual([])
})

const part = fc.oneof(
  fc.string().map((name) => image(name)),
  fc.string().map((name) => doc(name)),
  fc.string().map((text) => ({ type: "text", text }) as const)
)

it.prop([
  fc.array(
    fc.record({
      role: fc.constantFrom("user", "assistant", "system"),
      parts: fc.array(part, { maxLength: 6 }),
    }),
    { maxLength: 8 }
  ),
])(
  "one row per image or document a question holds, none from replies or text",
  (messages) => {
    const chat: UIMessage[] = messages.map((message, at) => ({
      id: `m${at}`,
      ...message,
    }))
    const expected = chat
      .filter((message) => message.role === "user")
      .flatMap((message) =>
        message.parts.flatMap((p, at) =>
          p.type === "text" ? [] : [{ messageId: message.id, part: at }]
        )
      )
    expect(
      attachmentsOf(chat).map(({ messageId, part }: AttachmentRow) => ({
        messageId,
        part,
      }))
    ).toEqual(expected)
  }
)

const proxy = drizzle(async (sql, params, method) => {
  const statement = sqlite.prepare(sql)
  const values = params.filter(isInput)
  if (method === "run") {
    statement.run(...values)
    return { rows: [] }
  }
  return {
    rows: statement.all(...values).map((row) => Object.values(row)),
  }
})

const list = (query: Partial<LibraryQuery> = {}) =>
  listAttachments(proxy, "u", {
    tab: "all",
    name: "",
    order: "newest",
    ...query,
  })

async function fill(count: number) {
  await index(
    Array.from({ length: count }, (_, at) => [
      question(`q${at}`, [image(`Photo${at}.jpg`), doc(`Plan-${at}.pdf`)]),
      reply(`r${at}`, 10_000 + at * 1000),
    ]).flat()
  )
}

test("the Library lists newest first, by tab, by part of a name in any case", async () => {
  await fill(3)
  expect((await list()).map((item) => item.name)).toEqual([
    "Plan-2.pdf",
    "Photo2.jpg",
    "Plan-1.pdf",
    "Photo1.jpg",
    "Plan-0.pdf",
    "Photo0.jpg",
  ])
  expect((await list({ tab: "images" })).map((item) => item.kind)).toEqual([
    "image",
    "image",
    "image",
  ])
  expect((await list({ tab: "files" })).map((item) => item.name)).toEqual([
    "Plan-2.pdf",
    "Plan-1.pdf",
    "Plan-0.pdf",
  ])
  expect((await list({ name: "PHOTO1" })).map((item) => item.name)).toEqual([
    "Photo1.jpg",
  ])
  expect(await list({ name: "%" })).toEqual([])
  expect((await list({ order: "oldest" })).at(0)?.name).toBe("Photo0.jpg")
})

test("Files holds PDFs and text files; a name folds A to Z as SQLite does", async () => {
  await index([
    question("q1", [doc("PackingList.md", "text/markdown"), doc("École.pdf")]),
    reply("r1", 5000),
  ])
  expect((await list({ tab: "files" })).map((item) => item.kind)).toEqual([
    "pdf",
    "text",
  ])
  expect((await list({ name: "packing" })).map((item) => item.name)).toEqual([
    "PackingList.md",
  ])
  expect((await list({ name: "COLE" })).map((item) => item.name)).toEqual([
    "École.pdf",
  ])
  expect((await list({ name: "É" })).map((item) => item.name)).toEqual([
    "École.pdf",
  ])
})

test("pages follow on from the last item, in either order, with none twice", async () => {
  await fill(LIBRARY_PAGE)
  for (const order of ["newest", "oldest"] as const) {
    const seen: number[] = []
    let page = await list({ order })
    while (page.length > 0) {
      seen.push(...page.map((item) => item.seq))
      const last = page.at(-1)
      page =
        last === undefined
          ? []
          : await list({ order, cursor: { at: last.at, seq: last.seq } })
    }
    expect(seen).toHaveLength(LIBRARY_PAGE * 2)
    expect(new Set(seen).size).toBe(seen.length)
  }
})

test("next and previous go round at the ends", async () => {
  expect(stepAround(4, 1, 5)).toBe(0)
  expect(stepAround(0, -1, 5)).toBe(4)
  expect(stepAround(2, 1, 5)).toBe(3)
  expect(stepAround(0, 1, 1)).toBe(0)
})

it.prop([
  fc
    .integer({ min: 1, max: 10_000 })
    .chain((length) =>
      fc.tuple(
        fc.constant(length),
        fc.integer({ min: 0, max: length - 1 }),
        fc.integer({ min: -1_000_000, max: 1_000_000 })
      )
    ),
])(
  "a step always lands on an item, and stepping back returns",
  ([length, at, step]) => {
    const to = stepAround(at, step, length)
    expect(to).toBeGreaterThanOrEqual(0)
    expect(to).toBeLessThan(length)
    expect(stepAround(to, -step, length)).toBe(at)
  }
)

test("a PDF saves as the text the chat kept", async () => {
  expect(downloadName({ name: "Plan.pdf", kind: "pdf" })).toBe("Plan.pdf.txt")
  expect(downloadName({ name: "notes.md", kind: "text" })).toBe("notes.md")
  expect(downloadName({ name: "a.jpg", kind: "image" })).toBe("a.jpg")
})

test("a chat from before the Library is unindexed until it's indexed whole, then its files list", async () => {
  sqlite.exec("update chat set indexed = 0 where userId = 'u' and id = 'c'")
  expect(await unindexedChats(d1, "u", 10)).toEqual([{ userId: "u", id: "c" }])
  expect(await list()).toEqual([])

  await index([question("q", [doc("old-notes.pdf")]), reply("r", 10_000)])

  expect(await unindexedChats(d1, "u", 10)).toEqual([])
  expect((await list()).map((item) => item.name)).toEqual(["old-notes.pdf"])
})
