// The sidebar's chats as server functions: the signed-in layout loads them with the account (getApp), on first load and when the router is invalidated;
// rename, pin, delete, search, usage and the Library go through here, each checked with zod and
// limited to the signed-in user's own chats.
import { env } from "cloudflare:workers"
import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import { getAgentByName } from "agents"
import { z } from "zod"

import { readSession } from "@/lib/auth/server"
import { signedIn } from "@/lib/auth/signed-in"
import { accountOf } from "@/lib/auth/session"
import { agentName, CHAT_ID } from "@/lib/chat/id"
import { listAttachments } from "@/lib/chat/library"
import { LIBRARY_ORDERS, LIBRARY_TABS } from "@/lib/chat/library-items"
import { listChatsWithPreviews, searchMessages } from "@/lib/chat/message-index"
import {
  deleteChatRow,
  unindexedChats,
  updateChat,
  type ChatOwner,
} from "@/lib/chat/store"
import { usageByModel } from "@/lib/chat/usage"
import { splitUsage } from "@/lib/settings/usage-split"

export const getApp = createServerFn({ method: "GET" }).handler(async () => {
  const session = await readSession(getRequest().headers)
  if (session === null) return null
  return {
    user: accountOf(session.user),
    chats: await listChatsWithPreviews(env.DB, session.user.id),
  }
})

export const getUsage = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .handler(async ({ context }) =>
    splitUsage(await usageByModel(env.DB, context.userId))
  )

export const NAME_MAX = 255

const Library = z.object({
  tab: z.enum(LIBRARY_TABS),
  name: z.string().max(NAME_MAX),
  order: z.enum(LIBRARY_ORDERS),
  cursor: z.object({ at: z.number().int(), seq: z.number().int() }).optional(),
})

export const getLibrary = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(Library)
  .handler(({ data, context }) => listAttachments(env.DB, context.userId, data))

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

const agentOf = (owner: ChatOwner) =>
  getAgentByName(env.ChatAgent, agentName(owner))

async function changeChat(
  userId: string,
  id: string,
  fields: Parameters<typeof updateChat>[2]
) {
  const owner = { userId, id }
  if (!(await updateChat(env.DB, owner, fields)))
    throw new Error("No such chat")
  try {
    await (await agentOf(owner)).chatsChanged()
  } catch (error) {
    console.error("Couldn't tell the chat's tabs the list changed", error)
  }
}

export const renameChat = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Rename)
  .handler(({ data: { id, title }, context }) =>
    changeChat(context.userId, id, { title })
  )

export const pinChat = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Pin)
  .handler(({ data: { id, pinned }, context }) =>
    changeChat(context.userId, id, { pinned })
  )

export const deleteChat = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .validator(Delete)
  .handler(async ({ data: { id }, context }) => {
    const owner = { userId: context.userId, id }
    if (!(await deleteChatRow(env.DB, owner))) throw new Error("No such chat")
    await (await agentOf(owner)).deleteChat()
  })

export const findInMessages = createServerFn({ method: "GET" })
  .middleware([signedIn])
  .validator(Find)
  .handler(({ data: { query }, context }) =>
    searchMessages(env.DB, context.userId, query)
  )

// Each is a call to its agent: well inside the free plan's 50 subrequests a request.
const INDEX_BATCH = 10

export const indexOlderChats = createServerFn({ method: "POST" })
  .middleware([signedIn])
  .handler(async ({ context }) => {
    const chats = await unindexedChats(env.DB, context.userId, INDEX_BATCH)
    const results = await Promise.allSettled(
      chats.map(async (owner) => (await agentOf(owner)).indexAll())
    )
    for (const result of results)
      if (result.status === "rejected")
        console.error("Couldn't index an older chat", result.reason)
    return results.filter((result) => result.status === "fulfilled").length
  })
