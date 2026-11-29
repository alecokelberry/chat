// The Library's index (what the browser needs of it is in
// src/lib/chat/library-items.ts, which imports no Drizzle): a D1 row per attachment of a question (an image or
// a document, src/lib/chat/attachments.ts), across all of a user's chats,
// for the Library page (src/routes/_app/library.tsx). The files themselves
// stay inside their chat's agent; a row holds only what the page lists
// (name, kind, size, when it was sent) and where the file is, and the page
// shows an image by asking that chat's agent for it (fileUrl). A chat's
// agent writes its rows in the same batch as Search's index
// (syncChatIndex, src/lib/chat/message-index.ts), so one path keeps both
// up to date and indexes an older chat whole. Rows belong to their chat's
// row in the chat list, so deleting a chat (or its user) deletes them too.
import { and, asc, desc, eq, gt, inArray, lt, or, sql } from "drizzle-orm"
import {
  type BaseSQLiteDatabase,
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"
import type { UIMessage } from "ai"

import { attachmentOf, documentKind } from "@/lib/chat/documents"
import {
  ATTACHMENT_KINDS,
  LIBRARY_PAGE,
  type AttachmentKind,
  type LibraryItem,
  type LibraryQuery,
  type LibraryTab,
} from "@/lib/chat/library-items"
import { field } from "@/lib/field"
import { chat } from "@/lib/chat/store"

/** One attachment. `seq` is its own integer key, never reused
 *  (AUTOINCREMENT), so a row's address (fileUrl) changes whenever its file
 *  does: an edit that swaps a file deletes its row and adds a new one. */
export const attachment = sqliteTable(
  "attachment",
  {
    seq: integer().primaryKey({ autoIncrement: true }),
    userId: text().notNull(),
    chatId: text().notNull(),
    messageId: text().notNull(),
    /** The part's place among its question's parts. */
    part: integer().notNull(),
    name: text().notNull(),
    kind: text({ enum: ATTACHMENT_KINDS }).notNull(),
    /** Bytes for an image, characters for a document. */
    size: integer().notNull(),
    /** When its question was sent (epoch ms). */
    at: integer().notNull(),
  },
  (table) => [
    uniqueIndex("attachment_part_idx").on(
      table.userId,
      table.chatId,
      table.messageId,
      table.part
    ),
    index("attachment_user_at_idx").on(table.userId, table.at, table.seq),
    foreignKey({
      columns: [table.userId, table.chatId],
      foreignColumns: [chat.userId, chat.id],
    }).onDelete("cascade"),
  ]
)

/** What a question's attachment puts in its row. `at` is null when the
 *  chat doesn't say when it was sent, and the chat's start stands in. */
export type AttachmentRow = {
  messageId: string
  part: number
  name: string
  kind: AttachmentKind
  size: number
  at: number | null
}

/** The longest file name a row keeps: a name comes from the browser. */
const NAME_MAX = 255

/** The bytes base64 data holds, near enough for a size. */
const dataBytes = (data: string) => Math.floor((data.length * 3) / 4)

/** A question part's row, or null for a part that isn't an attachment. */
function rowOf(
  part: UIMessage["parts"][number]
): Pick<AttachmentRow, "name" | "kind" | "size"> | null {
  const attachment = attachmentOf(part)
  if (attachment === null) return null
  if (attachment.kind === "image")
    return {
      name: attachment.name.slice(0, NAME_MAX),
      kind: "image",
      size: dataBytes(attachment.data),
    }
  return {
    name: attachment.name.slice(0, NAME_MAX),
    kind: documentKind(attachment),
    size: attachment.text.length,
  }
}

/** When the send of the question at `index` reached the server: its
 *  reply's `started` (src/lib/chat/reply-metadata.ts), or null. */
function sentAt(messages: readonly UIMessage[], index: number) {
  const reply = messages[index + 1]
  const started =
    reply?.role === "assistant" ? field(reply.metadata, "started") : undefined
  return typeof started === "number" ? started : null
}

/** The attachments of `messages`' questions, in order. */
export function attachmentsOf(messages: readonly UIMessage[]): AttachmentRow[] {
  return messages.flatMap((message, index) =>
    message.role === "user"
      ? message.parts.flatMap((part, at) => {
          const row = rowOf(part)
          return row === null
            ? []
            : [
                {
                  messageId: message.id,
                  part: at,
                  ...row,
                  at: sentAt(messages, index),
                },
              ]
        })
      : []
  )
}

/** A to Z as a to z, and nothing else, as SQLite's lower() does. */
const foldAscii = (text: string) =>
  text.replaceAll(/[A-Z]/g, (letter) => letter.toLowerCase())

const KINDS_OF: Record<LibraryTab, AttachmentKind[] | null> = {
  all: null,
  images: ["image"],
  files: ["pdf", "text"],
}

/** One page of the user's attachments that `query` asks for, from `db`
 *  (D1's Drizzle in the app). A name matches anywhere (SQLite's instr,
 *  so nothing typed is read as a pattern), A to Z in either case: D1's
 *  lower() folds only ASCII, so what's typed is folded the same way. */
export async function listAttachments<Result>(
  db: BaseSQLiteDatabase<"async", Result>,
  userId: string,
  { tab, name, order, cursor }: LibraryQuery
): Promise<LibraryItem[]> {
  const newest = order === "newest"
  const before = newest ? lt : gt
  const kinds = KINDS_OF[tab]
  return db
    .select({
      seq: attachment.seq,
      chatId: attachment.chatId,
      messageId: attachment.messageId,
      part: attachment.part,
      name: attachment.name,
      kind: attachment.kind,
      size: attachment.size,
      at: attachment.at,
    })
    .from(attachment)
    .where(
      and(
        eq(attachment.userId, userId),
        kinds === null ? undefined : inArray(attachment.kind, kinds),
        name === ""
          ? undefined
          : sql`instr(lower(${attachment.name}), ${foldAscii(name)}) > 0`,
        cursor === undefined
          ? undefined
          : or(
              before(attachment.at, cursor.at),
              and(
                eq(attachment.at, cursor.at),
                before(attachment.seq, cursor.seq)
              )
            )
      )
    )
    .orderBy(
      ...(newest
        ? [desc(attachment.at), desc(attachment.seq)]
        : [asc(attachment.at), asc(attachment.seq)])
    )
    .limit(LIBRARY_PAGE)
}
