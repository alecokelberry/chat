// The chat list the signed-in pages share, with optimistic rename, pin and delete (Delete has Undo: docs/decisions.md).
// A change stays shown until a load lands after its write finished and has it (src/lib/chat/list-changes.ts), so a write in flight never flicks the row back.
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useRouter } from "@tanstack/react-router"

import { toast } from "@/components/ui/toast"
import { deleteChat, pinChat, renameChat } from "@/lib/chat/list"
import {
  addChange,
  afterLoad,
  applyChanges,
  dropChange,
  finishChange,
  type Patch,
  type Pending,
} from "@/lib/chat/list-changes"
import { forget } from "@/lib/chat/messages-cache"
import type { ChatSummary } from "@/lib/chat/store"

export type ChatRef = Pick<ChatSummary, "id" | "title" | "pinned">

type ChatList = {
  chats: ChatSummary[]
  rename: (chat: ChatRef, title: string) => void
  pin: (chat: ChatRef, pinned: boolean) => void
  delete: (chat: ChatRef) => void
}

const ChatListContext = createContext<ChatList | null>(null)

export function useChatList(): ChatList {
  const list = use(ChatListContext)
  if (list === null) throw new Error("useChatList outside ChatListProvider")
  return list
}

const ListChangedContext = createContext<(() => Promise<void>) | null>(null)

export function useListChanged() {
  const listChanged = use(ListChangedContext)
  if (listChanged === null)
    throw new Error("useListChanged outside ChatListProvider")
  return listChanged
}

const SHOWN_FOR = 10_000

function focusNewPage() {
  if (
    document.activeElement === null ||
    document.activeElement === document.body
  )
    document.getElementById("main")?.focus()
}

// Memos kept: the compiler skips this component (try without catch).
export function ChatListProvider({
  chats: loaded,
  children,
}: {
  chats: ChatSummary[]
  children: ReactNode
}) {
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(new Set())
  const listed = useMemo(
    () =>
      deleting.size === 0
        ? loaded
        : loaded.filter((chat) => !deleting.has(chat.id)),
    [loaded, deleting]
  )
  const [changes, setChanges] = useState<Pending[]>([])
  const router = useRouter()
  const writing = useRef(0)
  const counter = useRef(0)
  const listChanged = useCallback(
    () => (writing.current > 0 ? Promise.resolve() : router.invalidate()),
    [router]
  )
  const chats = useMemo(() => applyChanges(listed, changes), [listed, changes])
  const [seen, setSeen] = useState(loaded)
  if (seen !== loaded) {
    setSeen(loaded)
    const waiting = afterLoad(changes, loaded)
    if (waiting !== changes) setChanges(waiting)
  }
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])
  const change = useCallback(
    async (next: Patch, write: () => Promise<unknown>, failed: string) => {
      const seq = (counter.current += 1)
      const drop = () => setChanges((shown) => dropChange(shown, seq))
      setChanges((shown) => addChange(shown, next, seq))
      const timer = setTimeout(drop, SHOWN_FOR)
      timers.current.add(timer)
      writing.current += 1
      try {
        try {
          await write()
          setChanges((shown) => finishChange(shown, seq))
        } catch {
          drop()
          toast.error(failed)
        }
        // Held until the list has loaded, so the change's own broadcast
        // landing meanwhile doesn't start a second load.
        await router.invalidate({ sync: true })
      } finally {
        writing.current -= 1
      }
    },
    [router]
  )
  const actions = useMemo<Omit<ChatList, "chats">>(
    () => ({
      rename: (chat, title) => {
        const clean = title.trim()
        if (clean === "" || clean === chat.title) return
        void change(
          { id: chat.id, title: clean },
          () => renameChat({ data: { id: chat.id, title: clean } }),
          "Couldn't rename the chat"
        )
      },
      pin: (chat, pinned) =>
        void change(
          { id: chat.id, pinned },
          () => pinChat({ data: { id: chat.id, pinned } }),
          pinned ? "Couldn't pin the chat" : "Couldn't unpin the chat"
        ),
      delete: ({ id }) => {
        const hide = (hidden: boolean) =>
          setDeleting((all) => {
            const next = new Set(all)
            if (hidden) next.add(id)
            else next.delete(id)
            return next
          })
        hide(true)
        forget(id)
        if (router.state.location.pathname === `/c/${id}`)
          void router.navigate({ to: "/" }).then(focusNewPage)
        let undone = false
        toast("Chat deleted", {
          action: {
            label: "Undo",
            onAction: () => {
              undone = true
              hide(false)
            },
          },
          onDismiss: () => {
            if (undone) return
            void (async () => {
              try {
                await deleteChat({ data: { id } })
              } catch {
                toast.error("Couldn't delete the chat")
              }
              await router.invalidate()
              hide(false)
            })()
          },
        })
      },
    }),
    [change, router]
  )
  const list = useMemo(() => ({ chats, ...actions }), [chats, actions])
  return (
    <ChatListContext value={list}>
      <ListChangedContext value={listChanged}>{children}</ListChangedContext>
    </ChatListContext>
  )
}
