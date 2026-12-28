import { fc, it } from "@fast-check/vitest"
import type { UIMessage } from "ai"
import { beforeEach, describe, expect, test } from "vitest"

import { upToReply } from "@/lib/chat/after-reply"
import {
  jsonChunks,
  searchMessages,
  syncChatIndex,
  wordsOf,
} from "@/lib/chat/message-index"
import { MATCH_END, MATCH_START } from "@/lib/chat/match-marks"
import { testD1 } from "@/lib/chat/test-d1"

// Runs the chat index against a real SQLite with the app's migrations (test-d1.ts), so the FTS5
// tokenizer and MATCH syntax are the live ones.
let sqlite: ReturnType<typeof testD1>["sqlite"]
let d1: D1Database

beforeEach(() => {
  ;({ sqlite, d1 } = testD1())
  sqlite.exec("pragma foreign_keys = on")
  for (const user of ["u", "v"])
    sqlite.exec(
      `insert into user (id, name, email, emailVerified, createdAt, updatedAt) values ('${user}', 'U', '${user}@x', 0, 0, 0)`
    )
  for (const [userId, id] of [
    ["u", "c"],
    ["u", "other"],
    ["v", "c"],
  ])
    sqlite.exec(
      `insert into chat (userId, id, createdAt, updatedAt) values ('${userId}', '${id}', 1000, 1000)`
    )
})

const owner = (id = "c", userId = "u") => ({ userId, id })

const sync = (
  messages: UIMessage[],
  whole = false,
  who: { userId: string; id: string } = owner()
) => syncChatIndex(d1, who, messages, whole)

const found = async (typed: string, userId = "u") =>
  (await searchMessages(d1, userId, typed)).map((match) => match.id)

const question = (id: string, ...parts: UIMessage["parts"]): UIMessage => ({
  id,
  role: "user",
  parts,
})

const words = (text: string): UIMessage["parts"][number] => ({
  type: "text",
  text,
})

const reply = (id: string, text: string): UIMessage => ({
  id,
  role: "assistant",
  parts: [words(text)],
})

const image = (filename: string): UIMessage["parts"][number] => ({
  type: "file",
  mediaType: "image/jpeg",
  filename,
  url: "data:image/jpeg;base64,AA==",
})

const doc = (name: string, text: string): UIMessage["parts"][number] => ({
  type: "data-document",
  data: { name, mediaType: "application/pdf", text, cut: false },
})

const indexed = (id = "c", userId = "u") =>
  sqlite
    .prepare("select indexed from chat where userId = ? and id = ?")
    .get(userId, id)?.indexed

test("a sent question and its reply are found, not the other user's", async () => {
  await sync([question("q", words("trail map")), reply("r", "Take the ridge")])
  expect(await found("trail")).toEqual(["c"])
  expect(await found("ridge")).toEqual(["c"])
  expect(await found("trail", "v")).toEqual([])
})

test("one owner never sees another's matches, though the chat id is the same", async () => {
  await sync([question("q", words("zebra"))])
  await sync([question("q2", words("zebra"))], false, owner("c", "v"))
  expect(await found("zebra", "u")).toEqual(["c"])
  expect(await found("zebra", "v")).toEqual(["c"])
  expect(
    sqlite.prepare("select count(*) as n from message_text").get()?.n
  ).toBe(2)
})

test("a sync after Edit drops the old question's words and the replaced reply", async () => {
  await sync([question("q", words("alpine lake")), reply("r1", "Lake Louise")])
  await sync([question("q", words("desert dunes")), reply("r2", "Sahara")])
  expect(await found("alpine")).toEqual([])
  expect(await found("louise")).toEqual([])
  expect(await found("desert")).toEqual(["c"])
  expect(await found("sahara")).toEqual(["c"])
})

test("a sync after Retry keeps the question and swaps the reply", async () => {
  await sync([question("q", words("capital")), reply("r1", "Lyon")])
  await sync([question("q", words("capital")), reply("r2", "Paris")])
  expect(await found("lyon")).toEqual([])
  expect(await found("paris")).toEqual(["c"])
  expect(await found("capital")).toEqual(["c"])
})

test("a turn writes only the last question onward; whole writes every message and marks the chat indexed", async () => {
  const chat = [
    question("q1", words("older words")),
    reply("r1", "older answer"),
    question("q2", words("newer words")),
    reply("r2", "newer answer"),
  ]
  await sync(chat)
  expect(await found("older")).toEqual([])
  expect(await found("newer")).toEqual(["c"])
  expect(indexed()).toBe(0)
  await sync(chat, true)
  expect(await found("older")).toEqual(["c"])
  expect(indexed()).toBe(1)
})

test("an empty chat can be indexed whole", async () => {
  await sync([], true)
  expect(indexed()).toBe(1)
  expect(await found("anything")).toEqual([])
})

test("a chat deleted mid-reply writes nothing", async () => {
  sqlite.exec("delete from chat where userId = 'u' and id = 'c'")
  await expect(
    sync([question("q", words("ghost"), image("ghost.jpg")), reply("r", "boo")])
  ).rejects.toThrow(/FOREIGN KEY/)
  expect(await found("ghost")).toEqual([])
  expect(sqlite.prepare("select count(*) as n from attachment").get()?.n).toBe(
    0
  )
})

test("deleting a chat deletes its words and files", async () => {
  await sync([question("q", words("keepsake"), image("a.jpg"))])
  sqlite.exec("delete from chat where userId = 'u' and id = 'c'")
  expect(await found("keepsake")).toEqual([])
  expect(sqlite.prepare("select count(*) as n from attachment").get()?.n).toBe(
    0
  )
})

test("a question's attachments are found by their names, not their text", async () => {
  await sync([
    question(
      "q",
      image("zion-sunrise.jpg"),
      doc("Quarterly-report-v12.pdf", "Revenue rose in the northwind region"),
      words("What changed?")
    ),
  ])
  for (const typed of ["sunrise", "quarterly report", "v12", "What changed"])
    expect(await found(typed)).toEqual(["c"])
  expect(await found("northwind")).toEqual([])
})

test("a file name is found by the words inside a CamelCase or IMG4021 name", async () => {
  await sync([
    question("q", image("IMG4021.jpg"), doc("PackingList.md", "Water")),
  ])
  for (const typed of ["list", "packinglist", "4021", "img4021"])
    expect(await found(typed)).toEqual(["c"])
  expect(await found("water")).toEqual([])
})

test("an edit that drops a file stops Search finding its name, and its Library row", async () => {
  await sync([question("q", image("beach.jpg"), words("hi")), reply("r", "ok")])
  expect(await found("beach")).toEqual(["c"])
  await sync([question("q", words("hi")), reply("r2", "ok")])
  expect(await found("beach")).toEqual([])
  expect(sqlite.prepare("select count(*) as n from attachment").get()?.n).toBe(
    0
  )
})

test("finds café when cafe is typed", async () => {
  await sync([question("q", words("a café near the station"))])
  expect(await found("cafe")).toEqual(["c"])
})

test("one result per chat, best line first with the words marked, at most 20", async () => {
  await sync([
    question("q1", words("wombat facts")),
    reply("r1", "wombats dig burrows"),
  ])
  const [match, ...rest] = await searchMessages(d1, "u", "wombat")
  expect(rest).toEqual([])
  expect(match?.id).toBe("c")
  expect(match?.snippet).toMatch(/\p{Cc}wombat/u)

  for (let n = 0; n < 25; n++) {
    sqlite.exec(
      `insert into chat (userId, id, createdAt, updatedAt) values ('u', 'many${n}', 1000, 1000)`
    )
    await sync([question("q", words("platypus"))], false, owner(`many${n}`))
  }
  expect(await found("platypus")).toHaveLength(20)
})

test("a long chat is written in several statements and every message is found", async () => {
  // 30 messages of 90,000 characters: over a bound value's limit, so the sync must split it.
  const chat = Array.from({ length: 30 }, (_, at) =>
    question(`q${at}`, words(`marker${at}x ${"lorem ".repeat(15_000)}`))
  )
  await sync(chat, true)
  expect(await found("marker0x")).toEqual(["c"])
  expect(await found("marker29x")).toEqual(["c"])
})

test("typing under two letters finds nothing", async () => {
  await sync([question("q", words("a b c"))])
  expect(await found("")).toEqual([])
  expect(await found("a")).toEqual([])
  expect(await found('"*')).toEqual([])
})

const typed = fc.string({
  unit: fc.oneof(
    fc.constantFrom(
      '"',
      "*",
      "(",
      ")",
      "-",
      ":",
      "^",
      "+",
      "'",
      " ",
      "NEAR",
      "AND",
      "OR",
      "NOT",
      "{",
      "}"
    ),
    fc.constantFrom("a", "é", "Z", "7", "ß", "日")
  ),
  maxLength: 30,
})

const word = fc.stringMatching(/^[a-z]{2,12}$/)

it.prop([typed])("whatever is typed, Search runs", async (text) => {
  await expect(searchMessages(d1, "u", text)).resolves.toBeInstanceOf(Array)
})

it.prop([
  word,
  word,
  fc.integer({ min: 2, max: 12 }),
  fc.constantFrom("", '"', "(", "-", "*", ":", "^"),
])(
  "finds a message by its words, the last one half typed, in any case and amid FTS5 syntax",
  async (first, second, typedLength, noise) => {
    const chatId = `p${crypto.randomUUID()}`
    sqlite.exec(
      `insert into chat (userId, id, createdAt, updatedAt) values ('u', '${chatId}', 1000, 1000)`
    )
    await sync(
      [question("q", words(`${first} then ${second}`))],
      false,
      owner(chatId)
    )
    const half = second.slice(0, typedLength)
    expect(
      await found(`${noise}${first.toUpperCase()}${noise} ${noise}${half}`)
    ).toContain(chatId)
  }
)

test("when the index write fails, the chat reads as unindexed", async () => {
  sqlite.exec("update chat set indexed = 1 where userId = 'u' and id = 'c'")
  const failing = Object.assign(Object.create(d1), {
    batch: async () => {
      throw new Error("D1 is down")
    },
  })
  await expect(
    syncChatIndex(
      failing,
      owner(),
      [{ id: "q", role: "user", parts: [{ type: "text", text: "hi" }] }],
      false
    )
  ).rejects.toThrow("D1 is down")
  expect(
    sqlite
      .prepare("select indexed from chat where userId = 'u' and id = 'c'")
      .get()
  ).toEqual({ indexed: 0 })
})

test("a turn indexed from the chat as it stood at its reply keeps its words when the next question has arrived", async () => {
  const chat = [
    question("q1", words("first needle")),
    reply("r1", "first answer"),
    question("q2", words("second")),
  ]
  await sync(chat)
  expect(await found("needle")).toEqual([])
  await sync(upToReply(chat, "r1"))
  expect(await found("needle")).toEqual(["c"])
  expect(await found("answer")).toEqual(["c"])
})

const count = (table: string) =>
  sqlite.prepare(`select count(*) as n from ${table}`).get()?.n

const thinking: UIMessage["parts"][number] = {
  type: "reasoning",
  text: "private musings",
}

test("a message's words are its text and file names, one per line, without its thinking", () => {
  expect(
    wordsOf({
      id: "m",
      role: "assistant",
      parts: [words("first"), thinking, words(""), words("second")],
    })
  ).toBe("first\nsecond")
  expect(wordsOf({ id: "m", role: "assistant", parts: [thinking] })).toBe("")
})

test("a message's words carry no match marks, stop at 100,000 characters and are trimmed", () => {
  const marked = wordsOf(
    question("m", words(`  a${MATCH_START}b${MATCH_END}c  `))
  )
  expect(marked).toBe("abc")
  const long = wordsOf(question("m", words(`${"x".repeat(99_999)} yyyy`)))
  expect(long).toBe("x".repeat(99_999))
})

test("a file name with no word break is its own words; one with breaks adds them", () => {
  expect(wordsOf(question("m", image("list.jpg")))).toBe("list.jpg")
  expect(wordsOf(question("m", image("PackingList.jpg")))).toBe(
    "PackingList.jpg Packing List.jpg"
  )
  expect(wordsOf(question("m", image("IMG4021.jpg")))).toBe(
    "IMG4021.jpg IMG 4021.jpg"
  )
})

test("a message with no words has no entry in the index", async () => {
  await sync([
    question("q", words("hello")),
    { id: "r", role: "assistant", parts: [thinking] },
  ])
  expect(count("message_text")).toBe(1)
})

const rowsIn = (chunk: string): unknown[] => {
  const rows: unknown = JSON.parse(chunk)
  return Array.isArray(rows) ? rows : []
}

describe("jsonChunks", () => {
  // Each row's JSON is 3 characters. A chunk costs 2 for its brackets and
  // 1 more per row (its comma), so two rows cost 10.
  const rows = [111, 222]
  test("keeps rows together up to the limit and splits past it", () => {
    expect(jsonChunks(rows, 10)).toEqual(["[111,222]"])
    expect(jsonChunks(rows, 9)).toEqual(["[111]", "[222]"])
  })

  test("a row longer than the limit still goes out, alone", () => {
    expect(jsonChunks([111], 1)).toEqual(["[111]"])
    expect(jsonChunks([], 1)).toEqual([])
  })

  it.prop([
    fc.array(fc.string({ maxLength: 40 }), { maxLength: 30 }),
    fc.integer({ min: 10, max: 400 }),
  ])(
    "every row comes out once, in order, in chunks within the limit",
    (list, max) => {
      const chunks = jsonChunks(list, max)
      expect(chunks.flatMap((chunk) => rowsIn(chunk))).toEqual(list)
      for (const chunk of chunks) {
        const inChunk = rowsIn(chunk).length
        if (inChunk > 1) expect(chunk.length).toBeLessThanOrEqual(max)
      }
    }
  )

  test("a long chat is indexed whole, though it goes in several statements", async () => {
    const turns = Array.from({ length: 6 }, (_, n) =>
      question(`q${n}`, words(`marker${n} ${"filler ".repeat(30_000)}`))
    )
    await sync(turns, true)
    for (let n = 0; n < 6; n++) expect(await found(`marker${n}`)).toEqual(["c"])
    expect(count("message_text")).toBe(6)
  })
})

test("what was typed is searched as words, the last one by its start", async () => {
  await sync([question("q", words("wombat facts"))])
  expect(await found("wom")).toEqual(["c"])
  expect(await found("wombat fac")).toEqual(["c"])
  expect(await found("wom facts")).toEqual([])
  expect(await found("wo")).toEqual(["c"])
  expect(await found("w")).toEqual([])
  expect(await found("!! ??")).toEqual([])
})

test("a chat's snippet is from its best matching message", async () => {
  await sync([
    question("q1", words(`wombat ${"filler ".repeat(40)}`)),
    reply("r1", "wombat wombat wombat"),
  ])
  const [match] = await searchMessages(d1, "u", "wombat")
  expect(match?.snippet).not.toContain("filler")
})

describe("a turn's files in the Library", () => {
  const rowsOf = () =>
    sqlite.prepare("select name, seq from attachment order by name").all()

  test("a turn writes only its own question's files", async () => {
    await sync([
      question("q1", image("older.jpg")),
      reply("r1", "ok"),
      question("q2", image("newer.jpg")),
      reply("r2", "ok"),
    ])
    expect(rowsOf().map((row) => row.name)).toEqual(["newer.jpg"])
  })

  test("a whole sync drops an earlier message's gone file and keeps the others' rows", async () => {
    const chat = (...files: string[]) => [
      question("q1", ...files.map(image)),
      reply("r1", "ok"),
      question("q2", words("again")),
    ]
    await sync(chat("a.jpg", "b.jpg"), true)
    const before = rowsOf()
    expect(before.map((row) => row.name)).toEqual(["a.jpg", "b.jpg"])
    await sync(chat("a.jpg"), true)
    expect(rowsOf().map((row) => row.name)).toEqual(["a.jpg"])
  })
})
