// A browser-only memory of recently opened chats' messages, so the chat
// screen can show a chat at once instead of suspending on its fetch (React
// holds a Suspense reveal back 300 ms after a fallback). preload(id) starts
// the agent's get-messages fetch when the pointer lands on a link to the
// chat; loadMessages(id) hands useAgentChat the promise. A settled promise
// carries React's status/value fields, so `use` reads it without
// suspending. The chat screen writes its messages back as they change
// (remember), so an Edit or Retry shows when you return; a chat shown from
// stale memory is checked against the agent once it shows (refetch). Keeps about 10 chats,
// oldest used dropped first; forget(id) drops a deleted one. Private chats
// never come here.
import type { UIMessage } from "ai"

const KEEP = 10

type Entry = Promise<UIMessage[]>

const chats = new Map<string, Entry>()
/** When each chat's messages were fetched, if memory still holds that
 *  fetch as it came (a screen's own writes take the stamp away). */
const knownAt = new Map<string, number>()
/** Chats whose fetch failed: shown empty, to be looked at again. */
const failed = new Set<string>()
/** A fetch older than this, or memory the screen wrote, is checked against the agent once shown. */
const FRESH_MS = 2000

/** Keeps `id` as the newest and drops the oldest past KEEP. */
function put(id: string, entry: Entry) {
  chats.delete(id)
  chats.set(id, entry)
  for (const old of chats.keys()) {
    if (chats.size <= KEEP) break
    chats.delete(old)
    knownAt.delete(old)
  }
}

/** A promise React's `use` reads without suspending: already settled. */
function settled(messages: UIMessage[]): Entry {
  return Object.assign(Promise.resolve(messages), {
    status: "fulfilled" as const,
    value: messages,
  })
}

/** Where a chat's agent answers with its messages. */
export const messagesUrl = (id: string) => `/api/chats/${id}/get-messages`

async function fetchMessages(id: string): Promise<UIMessage[]> {
  const response = await fetch(messagesUrl(id))
  if (!response.ok) throw new Error(`get-messages ${response.status}`)
  const text = await response.text()
  if (text.trim() === "") return []
  const messages: UIMessage[] = JSON.parse(text)
  return messages
}

/** Whether the cache already has this chat's fetch under way or done. */
export const isLoaded = (id: string) => chats.has(id)

/** Starts loading a chat's messages once, in the browser only. */
export function preload(id: string) {
  if (typeof window === "undefined" || chats.has(id)) return
  const entry: Entry = fetchMessages(id).then(
    (messages) => {
      // Not replaced meanwhile (remember, forget).
      if (chats.get(id) === entry) put(id, settled(messages))
      return messages
    },
    () => {
      if (chats.get(id) === entry) chats.delete(id)
      failed.add(id)
      return []
    }
  )
  knownAt.set(id, Date.now())
  put(id, entry)
}

/** The chat's messages: from memory when there, else fetched now. */
export function loadMessages(id: string) {
  preload(id)
  const entry = chats.get(id)
  if (entry === undefined) return Promise.resolve<UIMessage[]>([])
  put(id, entry)
  return entry
}

/** Saves what the chat screen shows, so coming back shows it. */
export function remember(id: string, messages: UIMessage[]) {
  if (messages.length === 0) return
  knownAt.delete(id)
  put(id, settled(messages))
}

/** Whether what memory holds for `id` may have changed behind its back
 *  (nothing live was feeding it lately), so the screen should look again. */
export function isStale(id: string) {
  if (failed.has(id)) return true
  if (!chats.has(id)) return false
  const at = knownAt.get(id)
  return at === undefined || Date.now() - at > FRESH_MS
}

/** The chat's messages from the agent now, or null if it can't be reached.
 *  The agent sends nothing on connect, so this is how a chat shown from
 *  memory catches up with a reply another tab or device added. */
export async function refetch(id: string) {
  try {
    const messages = await fetchMessages(id)
    failed.delete(id)
    remember(id, messages)
    return messages
  } catch {
    return null
  }
}

/** Drops a chat, once it's deleted. */
export function forget(id: string) {
  chats.delete(id)
  knownAt.delete(id)
  failed.delete(id)
}

let hovering: ReturnType<typeof setTimeout> | undefined
const HOVER_MS = 100

/** Handlers for a link to a chat: start its messages loading when a
 *  finger or mouse button lands, or a mouse rests on it a moment (not one
 *  that only crosses, which would wake an agent per row passed). */
export const chatIntent = (id: string) => ({
  onPointerDown: () => preload(id),
  onPointerEnter: (event: { pointerType: string }) => {
    if (event.pointerType !== "mouse") return
    clearTimeout(hovering)
    hovering = setTimeout(() => preload(id), HOVER_MS)
  },
  onPointerLeave: () => clearTimeout(hovering),
})
