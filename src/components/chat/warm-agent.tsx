// A new chat's agent connection, opened as its page opens, so the first
// question goes over a socket that is already up (as a follow-up does)
// instead of waiting for one. The app layout holds it: the page picks the
// next chat's id (useWarmChat) and the layout connects to that chat's agent;
// when the page moves on to /c/<id>, the chat screen takes the same socket
// over (useWarmAgent), so one socket serves the move. Connecting writes
// nothing: only the first question makes the chat's row. The layout hears
// the socket's CHATS_CHANGED, and holds a started chat's socket after its
// page is left until its row is in with a title (Settling): its agent says
// so only over that socket. An unstarted one closes once the app is on any
// other page. Private chats don't use it. Its code
// (the Agents SDK's React hook) loads in the browser after the page, as a
// chunk of its own (chat-socket.tsx), so a new chat's first load stays light.
import {
  createContext,
  lazy,
  Suspense,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { useLocation } from "@tanstack/react-router"

import { useChatList, useListChanged } from "@/components/chat/chat-list"
import type { Socket, Warm } from "@/components/chat/chat-socket"

export const WarmAgent = createContext<Warm | null>(null)
const SetWarmId = createContext<(id: string) => void>(() => {})

const Connection = lazy(() =>
  import("@/components/chat/chat-socket").then((m) => ({
    default: m.Connection,
  }))
)

// Long enough for a slow first reply and its title; a title that never
// comes (naming failed) shows on the next list load.
const SETTLE_FOR = 5 * 60_000

export function WarmAgentProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string>()
  const [sockets, setSockets] = useState<ReadonlyMap<string, Socket>>(new Map())
  const [started, setStarted] = useState<ReadonlySet<string>>(new Set())
  const pathname = useLocation({ select: (l) => l.pathname })
  const listChanged = useListChanged()
  // Added once, as the page moves on to the chat, so a chat settled while
  // its page is still open isn't added again.
  const [entered, setEntered] = useState<string>()
  if (id !== undefined && pathname === `/c/${id}` && entered !== id) {
    setEntered(id)
    setStarted(new Set(started).add(id))
  }
  const warming =
    id !== undefined && (pathname === "/" || pathname === `/c/${id}`)
      ? id
      : undefined
  const onAgent = useCallback((chat: string, agent: Socket | null) => {
    setSockets((all) => {
      const next = new Map(all)
      if (agent === null) next.delete(chat)
      else next.set(chat, agent)
      return next
    })
  }, [])
  const settle = useCallback((chat: string) => {
    setStarted((all) => {
      const next = new Set(all)
      next.delete(chat)
      return next
    })
  }, [])
  const held = new Set(started)
  if (warming !== undefined) held.add(warming)
  const agent = warming === undefined ? undefined : sockets.get(warming)
  const warm = useMemo(
    () =>
      warming === undefined || agent === undefined
        ? null
        : { id: warming, agent },
    [warming, agent]
  )
  return (
    <SetWarmId value={setId}>
      <WarmAgent value={warm}>
        <Suspense>
          {[...held].map((chat) => (
            <Connection
              key={chat}
              id={chat}
              onAgent={onAgent}
              onListChanged={listChanged}
            />
          ))}
        </Suspense>
        {[...started].map((chat) => (
          <Settling key={chat} id={chat} onSettled={settle} />
        ))}
        {children}
      </WarmAgent>
    </SetWarmId>
  )
}

/** Lets go of a chat started here once its row is in with a title, or
 *  after SETTLE_FOR. */
function Settling({
  id,
  onSettled,
}: {
  id: string
  onSettled: (id: string) => void
}) {
  const settled = useChatList().chats.some(
    (chat) => chat.id === id && chat.title !== null
  )
  useEffect(() => {
    if (settled) return onSettled(id)
    const timer = setTimeout(() => onSettled(id), SETTLE_FOR)
    return () => clearTimeout(timer)
  }, [id, settled, onSettled])
  return null
}

/** For a new chat's page: the chat it will start is `id`; connect to it.
 *  Says whether its socket exists yet: a send waits for that, since a question
 *  sent before there is one rides a socket of the chat screen's own, which
 *  dies with the screen if it is left before it opens (#493). */
export function useWarmChat(id: string) {
  const setId = use(SetWarmId)
  useEffect(() => setId(id), [id, setId])
  return use(WarmAgent)?.id === id
}
