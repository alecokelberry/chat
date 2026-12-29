// A chat: one Agents SDK AIChatAgent (a Durable Object) per chat, its
// messages in its own SQLite. A browser talks to it over a WebSocket
// (src/lib/chat/route.ts). Each send saves the message and streams the
// reply from src/lib/ai back to every open tab; Stop aborts the stream and
// the SDK keeps what arrived, and a dropped connection picks the stream
// back up from the SDK's buffer. A failed reply sends the chat a short
// reason (replyError); Retry asks again in its place (regenerate). An
// edited question arrives as a send that ends at it, under its old id: the
// SDK saves it and deletes every message after it (persistMessages'
// stale-row cleanup), so nothing here handles edits.
//
// It also keeps the chat's row in the D1 chat list (src/lib/chat/store.ts):
// a send adds the chat or moves it to the top, and once the first reply is
// in, Lightning names it (if that fails, the next reply tries again). A
// chat that already has a title, a rename's included, keeps it.
// After either, it tells its open tabs CHATS_CHANGED, so their sidebars
// load the list again; a rename or pin from the menu asks it to as well
// (chatsChanged). Deleting the chat from the menu ends with deleteChat:
// its tabs are told to leave, and a schedule (a durable alarm, retried if
// it fails) runs the SDK's destroy() at least a second later, which wipes
// the agent's storage (messages, stream buffers, everything) and evicts it.
// destroy() aborts the agent, so it must not run before the RPC's answer
// has left: in the RPC itself, or from an alarm due at once, it can beat
// that answer, and the Worker then reports a delete that worked as failed.
// The SDK's own deferred destroy waits a second for the same reason; the
// scheduler rounds a delay down to a whole second, so it takes 2 to be sure.
// A chat can come back in that window under the same id (a send reaching
// the agent, from a tab still open on it). That cancels a
// pending wipe before it awaits anything outside the agent, and a wipe
// already under way gives up if one arrives while it checks D1, or if the
// chat's row is back: a chat that came back keeps its messages.
//
// After every reply, finished, stopped or failed, it brings Search's index
// of the chat's words up to date (src/lib/chat/message-index.ts): that
// turn's question and reply, minus whatever an edit or Retry removed, or
// the whole chat if the index never held all of it (the chat's row says,
// as the send moves it up). Search also asks it to index itself whole
// (indexAll) when it opens, for a chat from before the index.
//
// Files, the sidebar's Files row (src/components/library/library-files.tsx), shows a question's file by
// asking for it here, at /api/chats/<id>/files/<message id>/<part>: the
// agent answers with an image's bytes, from the data URL the chat keeps,
// or a document's text, and the browser may keep it for good (the Library's address for a file
// changes when the file does, src/lib/chat/library.ts).
//
// A reply cut off by a deploy (the agent evicted mid-stream) keeps the
// words that arrived (the SDK saves them: persist defaults to true) and
// shows Retry, like a stopped one. The SDK's default would also call the
// model again to continue the partial reply, which needs assistant
// prefill, and NVIDIA's API has none, so a fresh answer would be glued
// onto the half one.
//
// A private chat (its id says so, src/lib/chat/id.ts) keeps nothing past
// its page: it never touches the chat list, Lightning's title, Search's
// index or the Library's, though its replies still count in Usage. Once a
// browser connects, a durable alarm checks every minute
// (PRIVATE_CHECK_EVERY): with no socket open and none closed in the last
// half minute (PRIVATE_GRACE; the close time is kept in storage, so it
// outlives an eviction), the agent wipes itself (destroy). The half minute
// lets a dropped socket reconnect without losing the chat; the alarm,
// rather than the close alone, means a close the agent never hears (an
// evicted object) still ends it within a couple of minutes.
//
// Each reply's metadata records who answered and how long it took, from
// the send to the last word, or to Stop or a failure, and how long the
// model thought, from its first thought to the end of its last (or to
// Stop), so the chat shows them after a reload too.
import { getCurrentAgent } from "agents"
import type { Connection, ConnectionContext } from "agents"
import {
  AIChatAgent,
  type ChatRecoveryOptions,
  type ChatResponseResult,
  type OnChatMessageOptions,
} from "@cloudflare/ai-chat"
import type { UIMessage } from "ai"
import { Buffer } from "node:buffer"

import { nameChat, releaseHeldReply, replyError, streamReply } from "@/lib/ai"
import { lastModel } from "@/lib/ai/models"
import { SESSION_HEADER, sessionLive } from "@/lib/auth/session-live"
import { afterReply, questionTitle, upToReply } from "@/lib/chat/after-reply"
import { recordUsage } from "@/lib/chat/usage"
import { CHAT_DELETED, CHATS_CHANGED } from "@/lib/chat/events"
import { themeSent, type AppAction } from "@/lib/chat/app-action"
import { attachmentOf } from "@/lib/chat/documents"
import { isPrivateChat, ownerOf } from "@/lib/chat/id"
import { syncChatIndex } from "@/lib/chat/message-index"
import { stoppedMetadata, type ReplyMetadata } from "@/lib/chat/reply-metadata"
import {
  getCustomize,
  hasChat,
  isUntitled,
  setFirstTitle,
  touchChat,
  type ChatOwner,
} from "@/lib/chat/store"

const textOf = (message: UIMessage | undefined) =>
  (message?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")

/** Seconds from a delete to its wipe: long enough for the delete's
 *  answer to reach the Worker first. The scheduler rounds the due time
 *  down to a whole second, so 2 waits 1 to 2 seconds. */
const WIPE_AFTER = 2

/** Seconds between a private chat's checks for an open page. */
const PRIVATE_CHECK_EVERY = 60

/** What a socket keeps: the session the Worker let it in with (route.ts). */
type SocketState = { sessionId: string }

/** Seconds between the checks that close sockets whose session has ended. Each wakes the object, and an
 *  object kept awake spends the free plan's Durable Object duration (13,000 GB-s a day; a 128 MB object
 *  awake all day spends 10,800), so it is rare: 288 wakes a day, a few percent of that for each chat
 *  left open. A local run (DEV_SIGN_IN) checks every 5 s so a test can see it. */
const sessionCheckEvery = (devSignIn: string) => (devSignIn === "1" ? 5 : 300)

/** Milliseconds a private chat waits after a socket closes for a
 *  reconnect before it may wipe itself. */
const PRIVATE_GRACE = 30_000

/** A Library request for a question's file: its message id and part. */
const FILE_PATH = /\/files\/([^/]+)\/(\d{1,3})$/

/** A question's part as a file: an image's bytes, or a document's text
 *  (what the chat kept of it), else 404. The browser may keep it for
 *  good: the Library's address changes with the file. */
function fileResponse(found: UIMessage["parts"][number] | undefined) {
  const attachment = found === undefined ? null : attachmentOf(found)
  if (attachment === null) return new Response(null, { status: 404 })
  const headers = {
    "Cache-Control": "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  }
  if (attachment.kind === "document")
    return new Response(attachment.text, {
      headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
    })
  // Node's Buffer (nodejs_compat) decodes natively, inside the 10 ms.
  return new Response(Buffer.from(attachment.data, "base64"), {
    headers: { ...headers, "Content-Type": attachment.mediaType },
  })
}

export class ChatAgent extends AIChatAgent<Env> {
  // The name (user id and chat id) goes to that user's own browser only.
  static options = { sendIdentityOnConnect: true }

  /** The user and the chat, from the agent's name (agentName). */
  private get owner(): ChatOwner {
    return ownerOf(this.name)
  }

  /** Whether this is a private chat, which keeps nothing past its page. */
  private get isPrivate() {
    return isPrivateChat(this.owner.id)
  }

  /** Where a private chat keeps when its socket last closed: in storage,
   *  not memory, so the grace outlives an eviction between the close and
   *  the alarm. None means no close was ever heard. */
  private static readonly LAST_CLOSE = "private-last-close"

  /** How often a socket's session is looked up again, at most. */
  private static readonly SESSION_RECHECK = 30_000

  /** When each open socket's session was last found good. */
  private readonly sessionChecked = new Map<string, number>()

  constructor(...args: ConstructorParameters<typeof AIChatAgent<Env>>) {
    super(...args)
    // The SDK wraps onMessage in its constructor, so this wraps its wrapper: every message from a socket
    // whose session has ended or been revoked closes the socket instead of reaching the chat.
    const handle = this.onMessage.bind(this)
    this.onMessage = async (connection, message) => {
      if (!(await this.sessionStillGood(connection))) {
        connection.close(4401, "Signed out")
        return
      }
      return handle(connection, message)
    }
  }

  private async sessionStillGood(connection: Connection, fresh = false) {
    const checked = this.sessionChecked.get(connection.id)
    if (
      !fresh &&
      checked !== undefined &&
      Date.now() - checked < ChatAgent.SESSION_RECHECK
    )
      return true
    const state: unknown = connection.state
    const sessionId =
      typeof state === "object" && state !== null
        ? Reflect.get(state, "sessionId")
        : undefined
    if (typeof sessionId !== "string") return false
    const good = await sessionLive(this.env.DB, sessionId)
    if (good) this.sessionChecked.set(connection.id, Date.now())
    return good
  }

  /** The alarm that closes sockets whose session has ended, even ones that never speak (they still get
   *  everything streamed to the chat). It stops itself once no socket is open. */
  async closeEndedSessions() {
    const open = [...this.getConnections()]
    await Promise.all(
      open.map(async (connection) => {
        if (!(await this.sessionStillGood(connection, true)))
          connection.close(4401, "Signed out")
      })
    )
    if (open.length > 0) return
    for (const pending of await this.listSchedules())
      if (pending.callback === "closeEndedSessions")
        await this.cancelSchedule(pending.id)
  }

  override async onConnect(connection: Connection, ctx: ConnectionContext) {
    // The Worker vouched for this session when the socket opened (route.ts).
    const sessionId = ctx.request.headers.get(SESSION_HEADER)
    if (sessionId === null) {
      connection.close(4401, "Signed out")
      return
    }
    const state: SocketState = { sessionId }
    connection.setState(state)
    // Idempotent: a reconnect, or a second tab, keeps the one alarm.
    await this.scheduleEvery(
      sessionCheckEvery(this.env.DEV_SIGN_IN),
      "closeEndedSessions"
    )
    // Idempotent: a reconnect, or a second tab, keeps the one alarm.
    if (this.isPrivate)
      await this.scheduleEvery(PRIVATE_CHECK_EVERY, "endIfLeft")
    // A held mock reply goes on once the chat has another connection.
    releaseHeldReply(this.name)
    return super.onConnect(connection, ctx)
  }

  override async onClose(
    connection: Connection,
    code: number,
    reason: string,
    wasClean: boolean
  ) {
    this.sessionChecked.delete(connection.id)
    if (this.isPrivate)
      this.ctx.storage.kv.put(ChatAgent.LAST_CLOSE, Date.now())
    return super.onClose(connection, code, reason, wasClean)
  }

  /** A private chat's alarm: wipes it once no page holds it (see the top
   *  of this file). */
  async endIfLeft() {
    const open = [...this.getConnections()].some(
      (connection) => connection.readyState === WebSocket.OPEN
    )
    const lastClose = this.ctx.storage.kv.get<number>(ChatAgent.LAST_CLOSE)
    // A chat whose close was never heard (an evicted object) has no close
    // time, so the first check with no socket ends it.
    if (open || Date.now() - (lastClose ?? 0) < PRIVATE_GRACE) return
    await this.destroy()
  }

  /** Tells this chat's open tabs the list changed. An RPC method, for
   *  the Worker (src/lib/chat/list.ts): browsers can't call it. */
  chatsChanged() {
    this.broadcast(CHATS_CHANGED)
  }

  /** Tells this chat's open tabs to leave, then deletes everything the
   *  agent keeps, for good, once the schedule runs at least a second later,
   *  unless the chat comes back first (see the top of this file). An RPC method,
   *  for the Worker (src/lib/chat/list.ts), once it has deleted the
   *  chat's row. */
  async deleteChat() {
    this.revived = false
    this.broadcast(CHAT_DELETED)
    await this.schedule(WIPE_AFTER, "wipe")
  }

  /** Whether the chat came back (a send) since its delete. */
  private revived = false

  /** Called as the chat comes back: drops a pending wipe, and stops one
   *  that's checking D1 right now. The schedules are the agent's own
   *  SQLite, so nothing else gets in while they're read. */
  private async keepChat() {
    this.revived = true
    for (const pending of await this.listSchedules())
      if (pending.callback === "wipe") await this.cancelSchedule(pending.id)
  }

  /** Puts every word the chat holds in Search's index and marks the chat
   *  indexed, an empty chat too. An RPC method, for the Worker
   *  (src/lib/chat/list.ts), on one of the user's unindexed chats. */
  async indexAll() {
    await syncChatIndex(this.env.DB, this.owner, this.messages, true)
  }

  /** Whether Search's index held all the chat's words when this turn's
   *  send came in. */
  private indexed = true

  /** A question's file for the Library (fileResponse); any other
   *  request goes on to the SDK. */
  override async onRequest(request: Request) {
    const file = FILE_PATH.exec(new URL(request.url).pathname)
    if (file === null) return super.onRequest(request)
    return this.partResponse(file)
  }

  /** The file a question's part holds, from FILE_PATH's match, or 404. */
  private partResponse(file: RegExpExecArray) {
    const [, messageId = "", part = ""] = file
    return fileResponse(
      this.messages.find((message) => message.id === messageId)?.parts[
        Number(part)
      ]
    )
  }

  /** What deleteChat's schedule runs: nothing if the chat came back. */
  async wipe() {
    if (await hasChat(this.env.DB, this.owner)) return
    // D1 let other calls in while it answered: a send may have arrived meanwhile.
    if (this.revived) return
    await this.destroy()
  }

  /** A reply cut off by a deploy keeps its words and stops (see the top
   *  of this file). */
  override async onChatRecovery(): Promise<ChatRecoveryOptions> {
    return { continue: false }
  }

  override async onChatMessage(
    _onFinish: unknown,
    options?: OnChatMessageOptions
  ) {
    const started = Date.now()
    await this.keepChat()
    const model = lastModel(this.messages).key
    // The owner's response style is read each turn, so a change in
    // Settings reaches the next message on any device.
    const [indexed, customize] = await Promise.all([
      // A private chat never joins the chat list.
      this.isPrivate ? true : touchChat(this.env.DB, this.owner),
      getCustomize(this.env.DB, this.owner.userId),
    ])
    this.indexed = indexed
    if (!this.isPrivate) this.broadcast(CHATS_CHANGED)
    const result = await streamReply(
      this.messages,
      options?.abortSignal,
      customize,
      (tokens) => {
        // Best effort: a reply that isn't counted still answered.
        this.ctx.waitUntil(
          recordUsage(this.env.DB, {
            userId: this.owner.userId,
            model,
            ...tokens,
          }).catch((error: unknown) => {
            console.error("Couldn't count the reply's usage", error)
          })
        )
      },
      this.name,
      this.isPrivate ? undefined : this.appAsk(options?.body)
    )
    let thinking: number | undefined
    return result.toUIMessageStreamResponse({
      onError: (error) => replyError(error, { model, agent: this.name }),
      messageMetadata: ({ part }): ReplyMetadata | undefined => {
        if (part.type === "start") return { model, started }
        if (part.type === "reasoning-start" && thinking === undefined) {
          thinking = Date.now()
          return { thinking }
        }
        if (part.type === "reasoning-end" && thinking !== undefined)
          return { thought: Date.now() - thinking }
        // At each step's end, not the reply's: the SDK replaces the finish
        // chunk's metadata on its way to the browser.
        if (part.type === "finish-step") return { ms: Date.now() - started }
        return undefined
      },
    })
  }

  /** What a reply's app actions need: the asking tab's theme and a way to message that socket alone, read as the turn starts. Another tab on the chat hears nothing. */
  private appAsk(body: unknown) {
    const { connection } = getCurrentAgent()
    return {
      theme: themeSent(body),
      send: (action: AppAction) => {
        if (connection?.readyState !== WebSocket.OPEN) return false
        connection.send(JSON.stringify(action))
        return true
      },
    }
  }

  override async onChatResponse(result: ChatResponseResult) {
    // Taken before anything awaits: the next question can arrive while
    // the chat is named, and the index takes the turn from the last question.
    const messages = upToReply(this.messages, result.message.id)
    const stopped = result.status === "aborted" || result.status === "error"
    await afterReply({
      saveTime: async () => {
        if (stopped) await this.saveTimeOf(result.message)
      },
      // A private chat has no title and isn't indexed.
      name: () =>
        this.isPrivate
          ? Promise.resolve()
          : this.nameIfUntitled(result.status === "error"),
      index: async () => {
        if (!this.isPrivate) await this.indexTurn(messages)
      },
    })
  }

  /** Writes this turn's question and reply to Search's index, or the
   *  whole chat if the index didn't hold it all, and drops what the chat
   *  no longer holds. Best effort: a chat that fails to index still
   *  answered, and syncChatIndex marks it unindexed, so Search or the
   *  Library indexes it whole on their next open. */
  private async indexTurn(messages: readonly UIMessage[]) {
    try {
      await syncChatIndex(this.env.DB, this.owner, messages, !this.indexed)
    } catch (error) {
      console.error("Couldn't index the chat's words for Search", error)
    }
  }

  // A stopped or failed reply ends without a finish, so its time is the
  // time to Stop or to the failure. The tab that pressed Stop stops
  // showing words at once, but the server keeps the words that reach it
  // before the Stop does, and the SDK sends the saved reply to every tab
  // but that one. Saving the time sends the reply to every tab, so that
  // one settles on what was saved too.
  private async saveTimeOf(reply: UIMessage) {
    const ended = stoppedMetadata(reply.metadata, Date.now())
    await this.persistMessages(
      this.messages.map((message) =>
        message.id === reply.id ? { ...message, metadata: ended } : message
      )
    )
  }

  // Named from the first question and the first reply (a stopped one
  // counts: it's what the chat holds), even when an earlier try failed.
  // A chat with no reply, or whose reply failed, takes its first
  // question's words, so it isn't left as "New chat".
  private async nameIfUntitled(failed: boolean) {
    const first = (role: UIMessage["role"]) =>
      textOf(this.messages.find((message) => message.role === role))
    const [question, reply] = [first("user"), first("assistant")]
    if (!(await isUntitled(this.env.DB, this.owner))) return
    const title =
      failed || reply === ""
        ? questionTitle(question)
        : await nameChat(question, reply, this.name)
    if (title === null) return
    await setFirstTitle(this.env.DB, this.owner, title)
    this.broadcast(CHATS_CHANGED)
  }
}
