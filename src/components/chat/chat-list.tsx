// The chat list the signed-in pages share, with optimistic rename, pin and delete (Delete has Undo: docs/decisions.md).
// Rename and pin run through useChange (src/components/ui/optimistic.ts): the change shows over the loaded list until the load after its write has landed, so a write in flight never flicks the row back.
import {
  createContext,
  use,
  useCallback,
  useMemo,
  useOptimistic,
  type ReactNode,
} from "react"
import { useRouter } from "@tanstack/react-router"

import { useChange, useUndoDelete } from "@/components/ui/optimistic"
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

/** What a change sets on a chat. */
type Patch = Pick<ChatSummary, "id"> & Partial<ChatSummary>

/** The list with `patch` applied, sorted the way the server sorts it (listChats): pins first, then latest activity, then id. */
function patched(chats: ChatSummary[], patch: Patch): ChatSummary[] {
  return chats
    .map((chat) => (chat.id === patch.id ? { ...chat, ...patch } : chat))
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
  const router = useRouter()
  const [change, writing] = useChange()
  const { hidden, remove } = useUndoDelete({
    message: "Chat deleted",
    failed: "Couldn't delete the chat",
    run: (id) => deleteChat({ data: { id } }),
  })
  const listed = useMemo(
    () =>
      hidden.size === 0
        ? loaded
        : loaded.filter((chat) => !hidden.has(chat.id)),
    [loaded, hidden]
  )
  const [chats, show] = useOptimistic(listed, patched)
  const listChanged = useCallback(
    () => (writing.current > 0 ? Promise.resolve() : router.invalidate()),
    [router, writing]
  )
  const actions = useMemo<Omit<ChatList, "chats">>(
    () => ({
      rename: (chat, title) => {
        const clean = title.trim()
        if (clean === "" || clean === chat.title) return
        change(
          () => show({ id: chat.id, title: clean }),
          () => renameChat({ data: { id: chat.id, title: clean } }),
          "Couldn't rename the chat"
        )
      },
      pin: (chat, pinned) =>
        change(
          () => show({ id: chat.id, pinned }),
          () => pinChat({ data: { id: chat.id, pinned } }),
          pinned ? "Couldn't pin the chat" : "Couldn't unpin the chat"
        ),
      delete: ({ id }) => {
        remove(id)
        forget(id)
        if (router.state.location.pathname === `/c/${id}`)
          void router.navigate({ to: "/" }).then(focusNewPage)
      },
    }),
    [change, show, remove, router]
  )
  const list = useMemo(() => ({ chats, ...actions }), [chats, actions])
  return (
    <ChatListContext value={list}>
      <ListChangedContext value={listChanged}>{children}</ListChangedContext>
    </ChatListContext>
  )
}
