// The chat list the signed-in pages share, with optimistic rename, pin and delete (Delete has Undo: docs/decisions.md).
// A change stays shown until a load has it, so a write in flight never flicks the row back.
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

type Change = Pick<ChatSummary, "id"> & Partial<ChatSummary>

const SHOWN_FOR = 10_000

function has(chat: ChatSummary, change: Change): boolean {
  const fields: Record<string, unknown> = chat
  return Object.entries(change).every(([key, value]) => fields[key] === value)
}

function applyChanges(chats: ChatSummary[], changes: Change[]): ChatSummary[] {
  if (changes.length === 0) return chats
  return chats
    .map((chat) =>
      changes.reduce<ChatSummary>(
        (shown, change) =>
          change.id === shown.id ? { ...shown, ...change } : shown,
        chat
      )
    )
    .toSorted(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.updatedAt - a.updatedAt ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    )
}

function focusNewPage() {
  if (
    document.activeElement === null ||
    document.activeElement === document.body
  )
    document.getElementById("main")?.focus()
}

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
  const [changes, setChanges] = useState<Change[]>([])
  const router = useRouter()
  const writing = useRef(0)
  const listChanged = useCallback(
    () => (writing.current > 0 ? Promise.resolve() : router.invalidate()),
    [router]
  )
  const chats = useMemo(() => applyChanges(listed, changes), [listed, changes])
  const [seen, setSeen] = useState(loaded)
  if (seen !== loaded) {
    setSeen(loaded)
    const waiting = changes.filter((change) => {
      const chat = loaded.find(({ id }) => id === change.id)
      return chat !== undefined && !has(chat, change)
    })
    if (waiting.length !== changes.length) setChanges(waiting)
  }
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])
  const change = useCallback(
    async (next: Change, write: () => Promise<unknown>, failed: string) => {
      const drop = () =>
        setChanges((shown) => shown.filter((other) => other !== next))
      const fields = Object.keys(next).filter((key) => key !== "id")
      setChanges((shown) => [
        ...shown.filter(
          (other) =>
            other.id !== next.id || !fields.some((field) => field in other)
        ),
        next,
      ])
      const timer = setTimeout(drop, SHOWN_FOR)
      timers.current.add(timer)
      writing.current += 1
      try {
        try {
          await write()
        } catch {
          drop()
          toast.error(failed)
        }
        await router.invalidate()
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
