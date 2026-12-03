// The sidebar's chats as server functions: the signed-in layout loads them with the account (getApp), on first load and when the router is invalidated;
// rename, pin, delete, search, usage, the Library and the Budget go through here, each checked with zod and
// limited to the signed-in user's own chats.
import { env } from "cloudflare:workers"
import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import { getAgentByName } from "agents"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"

import { AMOUNT_MAX, CATEGORY_MAX, KINDS, NOTE_MAX } from "@/lib/budget/items"
import { isDay, isMonth } from "@/lib/budget/month"
import { addTransaction, listMonth } from "@/lib/budget/transactions"
import { getAuth } from "@/lib/auth/server"
import { accountOf } from "@/lib/auth/session"
import { agentName, CHAT_ID } from "@/lib/chat/id"
import { listAttachments } from "@/lib/chat/library"
import { LIBRARY_ORDERS, LIBRARY_TABS } from "@/lib/chat/library-items"
import { searchMessages } from "@/lib/chat/message-index"
import {
  deleteChatRow,
  listChats,
  unindexedChats,
  updateChat,
  type ChatOwner,
} from "@/lib/chat/store"
import { usageByModel } from "@/lib/chat/usage"
import { splitUsage } from "@/lib/settings/usage-split"

async function userId(): Promise<string | null> {
  const session = await getAuth().api.getSession({
    headers: getRequest().headers,
  })
  return session?.user.id ?? null
}

export const getApp = createServerFn({ method: "GET" }).handler(async () => {
  const session = await getAuth().api.getSession({
    headers: getRequest().headers,
  })
  if (session === null) return null
  return {
    user: accountOf(session.user),
    chats: await listChats(env.DB, session.user.id),
  }
})

export const getUsage = createServerFn({ method: "GET" }).handler(async () => {
  const user = await userId()
  return splitUsage(user === null ? [] : await usageByModel(env.DB, user))
})

export const NAME_MAX = 255

const Library = z.object({
  tab: z.enum(LIBRARY_TABS),
  name: z.string().max(NAME_MAX),
  order: z.enum(LIBRARY_ORDERS),
  cursor: z.object({ at: z.number().int(), seq: z.number().int() }).optional(),
})

export const getLibrary = createServerFn({ method: "GET" })
  .validator(Library)
  .handler(async ({ data }) => {
    const user = await userId()
    return user === null ? [] : listAttachments(drizzle(env.DB), user, data)
  })

const BudgetMonth = z.object({ month: z.string().refine(isMonth) })

const BudgetTransaction = z.object({
  id: z.uuid(),
  kind: z.enum(KINDS),
  amount: z.number().int().min(1).max(AMOUNT_MAX),
  category: z.string().trim().min(1).max(CATEGORY_MAX),
  day: z.string().refine(isDay),
  note: z
    .string()
    .trim()
    .max(NOTE_MAX)
    .transform((note) => (note === "" ? null : note)),
})

export const getBudget = createServerFn({ method: "GET" })
  .validator(BudgetMonth)
  .handler(async ({ data }) => {
    const user = await userId()
    return user === null ? [] : listMonth(drizzle(env.DB), user, data.month)
  })

export const addBudgetTransaction = createServerFn({ method: "POST" })
  .validator(BudgetTransaction)
  .handler(async ({ data }) => {
    const user = await userId()
    if (user === null) throw new Error("Not signed in")
    await addTransaction(drizzle(env.DB), user, {
      ...data,
      createdAt: Date.now(),
    })
  })

export const TITLE_MAX = 200

export const QUERY_MAX = 200

const chatId = z.string().regex(CHAT_ID)
const Rename = z.object({
  id: chatId,
  title: z.string().trim().min(1).max(TITLE_MAX),
})
const Pin = z.object({ id: chatId, pinned: z.boolean() })
const Delete = z.object({ id: chatId })
const Find = z.object({ query: z.string().max(QUERY_MAX) })

async function ownChat(id: string): Promise<ChatOwner> {
  const user = await userId()
  if (user === null) throw new Error("Not signed in")
  return { userId: user, id }
}

const agentOf = (owner: ChatOwner) =>
  getAgentByName(env.ChatAgent, agentName(owner))

async function changeChat(
  id: string,
  fields: Parameters<typeof updateChat>[2]
) {
  const owner = await ownChat(id)
  if (!(await updateChat(env.DB, owner, fields)))
    throw new Error("No such chat")
  try {
    await (await agentOf(owner)).chatsChanged()
  } catch (error) {
    console.error("Couldn't tell the chat's tabs the list changed", error)
  }
}

export const renameChat = createServerFn({ method: "POST" })
  .validator(Rename)
  .handler(({ data: { id, title } }) => changeChat(id, { title }))

export const pinChat = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(({ data: { id, pinned } }) => changeChat(id, { pinned }))

export const deleteChat = createServerFn({ method: "POST" })
  .validator(Delete)
  .handler(async ({ data: { id } }) => {
    const owner = await ownChat(id)
    if (!(await deleteChatRow(env.DB, owner))) throw new Error("No such chat")
    await (await agentOf(owner)).deleteChat()
  })

export const findInMessages = createServerFn({ method: "GET" })
  .validator(Find)
  .handler(async ({ data: { query } }) => {
    const user = await userId()
    return user === null ? [] : searchMessages(env.DB, user, query)
  })

// Each is a call to its agent: well inside the free plan's 50 subrequests a request.
const INDEX_BATCH = 10

export const indexOlderChats = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await userId()
    if (user === null) return 0
    const chats = await unindexedChats(env.DB, user, INDEX_BATCH)
    const results = await Promise.allSettled(
      chats.map(async (owner) => (await agentOf(owner)).indexAll())
    )
    for (const result of results)
      if (result.status === "rejected")
        console.error("Couldn't index an older chat", result.reason)
    return results.filter((result) => result.status === "fulfilled").length
  }
)
