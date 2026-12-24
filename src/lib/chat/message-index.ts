// The chat index: what a chat's messages put in D1 for Search (src/components/
// chat/search-chats.tsx) and the Library (src/routes/_app/library.tsx), kept in
// step with them in one place. A chat's agent calls syncChatIndex with the
// chat's messages and whether to index it whole; Search calls searchMessages
// with what was typed. The statements, the JSON chunking and the choice of
// what changed are inside, so no caller can feed it the wrong slice. The chat
// list's previews read the same table (latestTexts, listChatsWithPreviews).
//
// Search's half is a D1 table of each message's text, and over it an
// FTS5 full-text index that SQLite keeps in step through triggers
// (migrations/…_message_fts.sql), so the tokenising and the ranking run in
// D1, never in the Worker's 10 ms. A chat's agent writes it after every
// reply, finished, stopped or failed (src/lib/chat/agent.ts): that turn's
// question and reply, and it drops whatever the chat no longer holds, so
// an edited question's old text and the replies an edit or Retry replaced
// stop matching. A question's attachments count by their file names. A
// chat whose words were never all indexed (one from before the index, or
// one whose index write failed, which marks it unindexed) is indexed whole instead:
// on its next reply, or sooner, when Search opens and asks the agents of a
// few such chats to (indexOlderChats, src/lib/chat/list.ts). Rows belong to their chat's row in the chat list, so
// deleting a chat (or its user) deletes its text too.
import {
  foreignKey,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"
import type { UIMessage } from "ai"

import { attachmentOf } from "@/lib/chat/documents"
import { attachmentsOf } from "@/lib/chat/library"
import { MATCH_END, MATCH_START } from "@/lib/chat/match-marks"
import { PREVIEW_RAW, previewOf } from "@/lib/chat/preview"
import {
  chat,
  listChats,
  type ChatOwner,
  type ChatSummary,
} from "@/lib/chat/store"

/** One message's text. `seq` is the index's row id: an integer key of its
 *  own, since FTS5 points at rows by an integer that must never change. */
export const messageText = sqliteTable(
  "message_text",
  {
    seq: integer().primaryKey(),
    userId: text().notNull(),
    chatId: text().notNull(),
    messageId: text().notNull(),
    text: text().notNull(),
  },
  (table) => [
    uniqueIndex("message_text_message_idx").on(
      table.userId,
      table.chatId,
      table.messageId
    ),
    foreignKey({
      columns: [table.userId, table.chatId],
      foreignColumns: [chat.userId, chat.id],
    }).onDelete("cascade"),
  ]
)

/** The most text a message keeps in the index: a very long reply still
 *  matches on its first 100,000 characters. */
const TEXT_MAX = 100_000

/** A part's words: a text part's text, and an attachment's file name
 *  (src/lib/chat/documents.ts), but not a document's text, which a
 *  search would match on every word of a long file. */
function partWords(part: UIMessage["parts"][number]) {
  if (part.type === "text") return part.text
  const attachment = attachmentOf(part)
  return attachment === null ? "" : nameWords(attachment.name)
}

/** A file name, then its words split where the index wouldn't: at a
 *  lower-to-upper case change and between letters and digits, so "list"
 *  finds PackingList.md and "4021" finds IMG4021.jpg. */
const nameWords = (name: string) => {
  const split = name
    .replaceAll(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    .replaceAll(/(\p{L})(\p{N})|(\p{N})(\p{L})/gu, "$1$3 $2$4")
  return split === name ? name : `${name} ${split}`
}

/** A message's words: its text parts (a question, a reply's answer) and
 *  its attachments' names, not its thinking or tool calls. */
export function wordsOf(message: UIMessage) {
  return message.parts
    .map(partWords)
    .filter((words) => words !== "")
    .join("\n")
    .replaceAll(MATCH_START, "")
    .replaceAll(MATCH_END, "")
    .slice(0, TEXT_MAX)
    .trim()
}

/** The most JSON one statement carries: D1 refuses a bound value or row of
 *  about 2 MB, so a chat of many long messages is written in several. */
const JSON_MAX = 200_000

/** `rows` as JSON lists of at most `max` characters each (a row longer than
 *  that alone, none holds more than TEXT_MAX of text plus its escapes). */
function jsonChunks<Row>(rows: readonly Row[], max = JSON_MAX) {
  const chunks: string[] = []
  let current: string[] = []
  let size = 2
  for (const row of rows) {
    const json = JSON.stringify(row)
    if (current.length > 0 && size + json.length + 1 > max) {
      chunks.push(`[${current.join(",")}]`)
      current = []
      size = 2
    }
    current.push(json)
    size += json.length + 1
  }
  if (current.length > 0) chunks.push(`[${current.join(",")}]`)
  return chunks
}

/** A statement for D1: its SQL and what to bind. */
type Statement = { sql: string; params: unknown[] }

/** The statements that bring the chat's Library rows up to `messages`, the
 *  whole chat, run in syncChatIndex's batch: drop the rows of messages it no
 *  longer holds and of every `turn` message (the last question onward),
 *  and of `changed` messages' parts that are gone or now hold another file
 *  (another name, kind or size), then add `changed`'s attachments. Any
 *  other attachment keeps its row (and its seq). A
 *  row is a few names and numbers, so one statement holds them all, well
 *  under D1's 2 MB for a bound value. */
function attachmentStatements(
  { userId, id }: ChatOwner,
  messages: readonly UIMessage[],
  changed: readonly UIMessage[],
  turn: readonly UIMessage[]
): Statement[] {
  const changedIds = new Set(changed.map((message) => message.id))
  // From the whole chat, since a question's time is on the reply after it.
  const rows = JSON.stringify(
    attachmentsOf(messages).filter((row) => changedIds.has(row.messageId))
  )
  return [
    {
      sql: `delete from attachment where userId = ?1 and chatId = ?2
        and messageId not in (select value from json_each(?3))`,
      params: [
        userId,
        id,
        JSON.stringify(messages.map((message) => message.id)),
      ],
    },
    // The turn's question and what follows lose all their rows and get
    // them back, so an edit always gives its files new addresses: one
    // that swaps a file for another of the same name, kind and size would
    // otherwise keep the old file's address, and the browser its year-long
    // cached copy.
    {
      sql: `delete from attachment where userId = ?1 and chatId = ?2
        and messageId in (select value from json_each(?3))`,
      params: [userId, id, JSON.stringify(turn.map((message) => message.id))],
    },
    // A whole index (an older chat, or one a failed turn left unindexed)
    // keeps the rows of the rest that still match, so their cached files
    // stay good.
    {
      sql: `delete from attachment where userId = ?1 and chatId = ?2
        and messageId in (select value from json_each(?3))
        and not exists (select 1 from json_each(?4)
          where value ->> 'messageId' = attachment.messageId
          and value ->> 'part' = attachment.part
          and value ->> 'name' = attachment.name
          and value ->> 'kind' = attachment.kind
          and value ->> 'size' = attachment.size)`,
      params: [userId, id, JSON.stringify([...changedIds]), rows],
    },
    // `where true` tells SQLite the upsert's ON CONFLICT isn't the
    // SELECT's. The chat's start stands in for a time the chat doesn't
    // hold.
    {
      sql: `insert into attachment
        (userId, chatId, messageId, part, name, kind, size, at)
        select ?1, ?2, value ->> 'messageId', value ->> 'part',
          value ->> 'name', value ->> 'kind', value ->> 'size',
          coalesce(value ->> 'at',
            (select createdAt from chat where userId = ?1 and id = ?2))
        from json_each(?3) where true
        on conflict do nothing`,
      params: [userId, id, rows],
    },
  ]
}

/** Brings the chat's text in Search's index, and its files in the
 *  Library's, up to `messages`, the whole chat: drops what it no longer
 *  holds, then writes what changed (the last question and everything after
 *  it, or every message when `whole`), and with `whole` marks the chat
 *  indexed (src/lib/chat/store.ts). A few statements, the message list sent as
 *  JSON, in pieces when a chat's text is long. If the chat's row is gone
 *  (deleted mid-reply), the write fails and nothing changes. */
export async function syncChatIndex(
  d1: D1Database,
  { userId, id }: ChatOwner,
  messages: readonly UIMessage[],
  whole: boolean
) {
  const question = messages.findLastIndex((message) => message.role === "user")
  const turn = messages.slice(Math.max(question, 0))
  const changed = whole ? messages : turn
  const ids = JSON.stringify(messages.map((message) => message.id))
  const rows = jsonChunks(
    changed
      .map((message) => ({ id: message.id, text: wordsOf(message) }))
      .filter((row) => row.text !== "")
  )
  // Raw D1 statements: Drizzle's builder can't say "not in json_each",
  // nor an upsert from a SELECT. One batch, so all or none apply.
  try {
    await d1.batch([
      d1
        .prepare(
          `delete from message_text where userId = ?1 and chatId = ?2
        and messageId not in (select value from json_each(?3))`
        )
        .bind(userId, id, ids),
      // An unchanged message is left alone, so its index entry isn't
      // rewritten. `where true` tells SQLite the upsert's ON CONFLICT isn't
      // the SELECT's.
      ...rows.map((json) =>
        d1
          .prepare(
            `insert into message_text (userId, chatId, messageId, text)
        select ?1, ?2, value ->> 'id', value ->> 'text'
        from json_each(?3) where true
        on conflict (userId, chatId, messageId) do update
        set text = excluded.text where text is not excluded.text`
          )
          .bind(userId, id, json)
      ),
      ...attachmentStatements({ userId, id }, messages, changed, turn).map(
        ({ sql, params }) => d1.prepare(sql).bind(...params)
      ),
      ...(whole
        ? [
            d1
              .prepare(
                "update chat set indexed = 1 where userId = ?1 and id = ?2"
              )
              .bind(userId, id),
          ]
        : []),
    ])
  } catch (error) {
    // The index no longer holds this turn, so the chat is unindexed: its
    // next Search or Library open indexes it whole. If this write fails
    // too, the turn stays missing.
    try {
      await d1
        .prepare("update chat set indexed = 0 where userId = ?1 and id = ?2")
        .bind(userId, id)
        .run()
    } catch (markError) {
      console.error("Couldn't mark the chat unindexed", markError)
    }
    throw error
  }
}

/** The start (PREVIEW_RAW characters) of each given chat's latest indexed message, by chat id:
 *  the chat list's previews, cut in D1 so the Worker never reads whole messages. A chat with
 *  nothing indexed has no entry. */
export async function latestTexts(
  d1: D1Database,
  userId: string,
  chatIds: readonly string[]
): Promise<Map<string, string>> {
  if (chatIds.length === 0) return new Map()
  const { results } = await d1
    .prepare(
      `select value as id, (select substr(text, 1, ?3) from message_text
        where userId = ?1 and chatId = value order by seq desc limit 1) as text
      from json_each(?2)`
    )
    .bind(userId, JSON.stringify(chatIds), PREVIEW_RAW)
    .all<{ id: string; text: string | null }>()
  const texts = new Map<string, string>()
  for (const { id, text } of results) if (text !== null) texts.set(id, text)
  return texts
}

/** The chats that get a preview: the first of the list (pins, then latest
 *  activity), which covers what a row shows before "Show more" and the
 *  drawer's first screen. The cap keeps a list load's D1 reads to a few
 *  hundred rows, since `message_text` has no index in sequence order; older
 *  rows show the title alone. */
export const PREVIEWED = 100

/** The user's chats for the list, each with its preview (null when its latest message is
 *  unindexed, empty or only code). */
export async function listChatsWithPreviews(
  d1: D1Database,
  userId: string
): Promise<ChatSummary[]> {
  const chats = await listChats(d1, userId)
  const texts = await latestTexts(
    d1,
    userId,
    chats.slice(0, PREVIEWED).map((chat) => chat.id)
  )
  return chats.map((chat) => {
    const raw = texts.get(chat.id)
    return { ...chat, preview: raw === undefined ? null : previewOf(raw) }
  })
}

/** The FTS5 query for what was typed: its words, each quoted, so nothing
 *  typed is read as FTS5's syntax, the last one a prefix, since it may be
 *  half typed. Null below two letters. */
function matchQuery(typed: string): string | null {
  const words = typed.match(/[\p{L}\p{N}]+/gu) ?? []
  if (words.join("").length < 2) return null
  return words
    .map((word, index) => `"${word}"${index === words.length - 1 ? "*" : ""}`)
    .join(" ")
}

/** A chat whose messages hold the words: its best matching line, the
 *  words between MATCH_START and MATCH_END. */
export type MessageMatch = { id: string; snippet: string }

/** The most chats a search returns. */
const MATCHES_MAX = 20

/** The user's chats whose messages hold every word typed, best match
 *  first, one per chat. */
export async function searchMessages(
  d1: D1Database,
  userId: string,
  typed: string
): Promise<MessageMatch[]> {
  const query = matchQuery(typed)
  if (query === null) return []
  // Several messages of one chat can match: take the best few hundred,
  // then the first of each chat.
  const { results: rows } = await d1
    .prepare(
      `select message_text.chatId as id,
      snippet(message_fts, 0, ?1, ?2, '…', 12) as snippet
    from message_fts join message_text on message_text.seq = message_fts.rowid
    where message_fts match ?3 and message_text.userId = ?4
    order by message_fts.rank limit 200`
    )
    .bind(MATCH_START, MATCH_END, query, userId)
    .all<MessageMatch>()
  const best = new Map<string, MessageMatch>()
  for (const row of rows) if (!best.has(row.id)) best.set(row.id, row)
  return [...best.values()].slice(0, MATCHES_MAX)
}
