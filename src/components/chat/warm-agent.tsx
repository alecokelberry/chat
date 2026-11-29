// A new chat's agent connection, opened as its page opens, so the first
// question goes over a socket that is already up (as a follow-up does)
// instead of waiting for one. The app layout holds it: the page picks the
// next chat's id (useWarmChat) and the layout connects to that chat's agent;
// when the page moves on to /c/<id>, the chat screen takes the same socket
// over (useWarmAgent), so one socket serves the move. Connecting writes
// nothing: only the first question makes the chat's row. The socket closes
// once the app is on any other page. Private chats don't use it. Its code
// (the Agents SDK's React hook) loads in the browser after the page, as a
// chunk of its own (chat-socket.tsx), so a new chat's first load stays light.
import {
  createContext,
  lazy,
  Suspense,
  use,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import { useLocation } from "@tanstack/react-router"

import type { Warm } from "@/components/chat/chat-socket"

export const WarmAgent = createContext<Warm | null>(null)
const SetWarmId = createContext<(id: string) => void>(() => {})

const Connection = lazy(() =>
  import("@/components/chat/chat-socket").then((m) => ({
    default: m.Connection,
  }))
)

export function WarmAgentProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string>()
  const [warm, setWarm] = useState<Warm | null>(null)
  const pathname = useLocation({ select: (l) => l.pathname })
  const wanted =
    id !== undefined && (pathname === "/" || pathname === `/c/${id}`)
  return (
    <SetWarmId value={setId}>
      <WarmAgent value={wanted ? warm : null}>
        {wanted && (
          <Suspense>
            <Connection key={id} id={id} onAgent={setWarm} />
          </Suspense>
        )}
        {children}
      </WarmAgent>
    </SetWarmId>
  )
}

/** For a new chat's page: the chat it will start is `id`; connect to it. */
export function useWarmChat(id: string) {
  const setId = use(SetWarmId)
  useEffect(() => setId(id), [id, setId])
}
