// The chat list in D1 through Drizzle, per user. The table here is the schema: `pnpm db:generate` writes
// its migrations into migrations/.
import { and, desc, eq, isNull } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core"

import { toCustomize, type Customize } from "@/lib/ai/style"

// Better Auth's user table (migrations/0001_auth.sql); not exported, so drizzle-kit leaves it alone.
const user = sqliteTable("user", {
  id: text().primaryKey(),
  responseStyle: text().notNull(),
  customInstructions: text().notNull(),
})

export const chat = sqliteTable(
  "chat",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    id: text().notNull(),
    title: text(),
    pinned: integer({ mode: "boolean" }).notNull().default(false),
    indexed: integer({ mode: "boolean" }).notNull().default(false),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.id] }),
    index("chat_userId_updatedAt_idx").on(table.userId, table.updatedAt),
  ]
)

export type ChatSummary = {
  id: string
  title: string | null
  pinned: boolean
  updatedAt: number
  createdAt: number
  /** The start of the latest message as plain text; null until the chat is indexed. */
  preview: string | null
}

export type ChatOwner = { userId: string; id: string }

const db = (d1: D1Database) => drizzle(d1)
const isChat = ({ userId, id }: ChatOwner) =>
  and(eq(chat.userId, userId), eq(chat.id, id))

export async function getCustomize(
  d1: D1Database,
  userId: string
): Promise<Customize> {
  const [row] = await db(d1)
    .select({ style: user.responseStyle, custom: user.customInstructions })
    .from(user)
    .where(eq(user.id, userId))
  return row === undefined ? { style: "default", custom: "" } : toCustomize(row)
}

export async function touchChat(
  d1: D1Database,
  { userId, id }: ChatOwner
): Promise<boolean> {
  const now = Date.now()
  const [row] = await db(d1)
    .insert(chat)
    .values({ userId, id, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [chat.userId, chat.id],
      set: { updatedAt: now },
    })
    .returning({ indexed: chat.indexed })
  return row?.indexed ?? false
}

export async function isUntitled(
  d1: D1Database,
  owner: ChatOwner
): Promise<boolean> {
  const row = await db(d1)
    .select({ title: chat.title })
    .from(chat)
    .where(isChat(owner))
    .get()
  return row !== undefined && row.title === null
}

export async function hasChat(
  d1: D1Database,
  owner: ChatOwner
): Promise<boolean> {
  const row = await db(d1)
    .select({ id: chat.id })
    .from(chat)
    .where(isChat(owner))
    .get()
  return row !== undefined
}

export async function setFirstTitle(
  d1: D1Database,
  owner: ChatOwner,
  title: string
) {
  await db(d1)
    .update(chat)
    .set({ title })
    .where(and(isChat(owner), isNull(chat.title)))
}

export async function updateChat(
  d1: D1Database,
  owner: ChatOwner,
  fields: Partial<Pick<ChatSummary, "title" | "pinned">>
): Promise<boolean> {
  const rows = await db(d1)
    .update(chat)
    .set(fields)
    .where(isChat(owner))
    .returning({ id: chat.id })
  return rows.length > 0
}

export async function deleteChatRow(
  d1: D1Database,
  owner: ChatOwner
): Promise<boolean> {
  const rows = await db(d1)
    .delete(chat)
    .where(isChat(owner))
    .returning({ id: chat.id })
  return rows.length > 0
}

/** Deletes a chat: what its agent keeps first, then its row, so a failed
 *  wipe leaves the row and the delete can be tried again. */
export async function removeChat(
  d1: D1Database,
  owner: ChatOwner,
  wipeAgent: () => Promise<void>
) {
  if (!(await hasChat(d1, owner))) throw new Error("No such chat")
  await wipeAgent()
  await deleteChatRow(d1, owner)
}

export async function unindexedChats(
  d1: D1Database,
  userId: string,
  limit: number
): Promise<ChatOwner[]> {
  return db(d1)
    .select({ userId: chat.userId, id: chat.id })
    .from(chat)
    .where(and(eq(chat.userId, userId), eq(chat.indexed, false)))
    .orderBy(desc(chat.updatedAt))
    .limit(limit)
}

export async function listChats(
  d1: D1Database,
  userId: string
): Promise<Omit<ChatSummary, "preview">[]> {
  return db(d1)
    .select({
      id: chat.id,
      title: chat.title,
      pinned: chat.pinned,
      updatedAt: chat.updatedAt,
      createdAt: chat.createdAt,
    })
    .from(chat)
    .where(eq(chat.userId, userId))
    .orderBy(desc(chat.pinned), desc(chat.updatedAt), chat.id)
}
