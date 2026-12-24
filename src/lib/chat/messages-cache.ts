// A browser-only memory of recently opened chats' messages, so the chat screen shows at once instead of suspending.
// preload(id) starts the fetch on pointer intent; loadMessages hands useAgentChat a settled promise `use` reads sync.
// Keeps about 10 chats; private chats never come here.
import type { UIMessage } from "ai"

const KEEP = 10

type Entry = Promise<UIMessage[]>

const chats = new Map<string, Entry>()
const knownAt = new Map<string, number>()
const failed = new Set<string>()
const FRESH_MS = 2000

function put(id: string, entry: Entry) {
  chats.delete(id)
  chats.set(id, entry)
  for (const old of chats.keys()) {
    if (chats.size <= KEEP) break
    chats.delete(old)
    knownAt.delete(old)
  }
}

function settled(messages: UIMessage[]): Entry {
  return Object.assign(Promise.resolve(messages), {
    status: "fulfilled" as const,
    value: messages,
  })
}

export const messagesUrl = (id: string) => `/api/chats/${id}/get-messages`

async function fetchMessages(id: string): Promise<UIMessage[]> {
  const response = await fetch(messagesUrl(id))
  if (!response.ok) throw new Error(`get-messages ${response.status}`)
  const text = await response.text()
  if (text.trim() === "") return []
  const messages: UIMessage[] = JSON.parse(text)
  return messages
}

export const isLoaded = (id: string) => chats.has(id)

/** The chat's last load failed, so an empty list means "couldn't load", not "empty". */
export const loadFailed = (id: string) => failed.has(id)

export function preload(id: string) {
  if (typeof window === "undefined" || chats.has(id)) return
  const entry: Entry = fetchMessages(id).then(
    (messages) => {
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

export function loadMessages(id: string) {
  preload(id)
  const entry = chats.get(id)
  if (entry === undefined) return Promise.resolve<UIMessage[]>([])
  put(id, entry)
  return entry
}

export function remember(id: string, messages: UIMessage[]) {
  if (messages.length === 0) return
  knownAt.delete(id)
  put(id, settled(messages))
}

export function isStale(id: string) {
  if (failed.has(id)) return true
  if (!chats.has(id)) return false
  const at = knownAt.get(id)
  return at === undefined || Date.now() - at > FRESH_MS
}

export async function refetch(id: string) {
  try {
    const messages = await fetchMessages(id)
    failed.delete(id)
    // Not cached here: the chat screen caches what it shows, and a copy that
    // landed after a reply finished would put an older one over it (#588).
    return messages
  } catch {
    failed.add(id)
    return null
  }
}

export function forget(id: string) {
  chats.delete(id)
  knownAt.delete(id)
  failed.delete(id)
}

let hovering: ReturnType<typeof setTimeout> | undefined
const HOVER_MS = 100

export const chatIntent = (id: string) => ({
  onPointerDown: () => preload(id),
  onPointerEnter: (event: { pointerType: string }) => {
    if (event.pointerType !== "mouse") return
    clearTimeout(hovering)
    hovering = setTimeout(() => preload(id), HOVER_MS)
  },
  onPointerLeave: () => clearTimeout(hovering),
})
