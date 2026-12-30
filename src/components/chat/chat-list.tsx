// The chat list the signed-in pages share, with optimistic rename, pin and delete (Delete, of one chat or several, has Undo: docs/decisions.md).
// A change stays shown until a load lands after its write finished and has it (src/lib/chat/list-changes.ts), so a write in flight never flicks the row back.
import {
  createContext,
  use,
  useEffect,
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
  deleteMany: (chats: ChatRef[]) => void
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

/** How long the toast with Undo stays: the only way back from a delete, and 5 s let a tap that just missed open the chat under it. Plain toasts keep ui-sdk's 5 s. */
const UNDO_FOR = 10_000

export function ChatListProvider({
  chats: loaded,
  children,
}: {
  chats: ChatSummary[]
  children: ReactNode
}) {
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(new Set())
  const listed =
    deleting.size === 0
      ? loaded
      : loaded.filter((chat) => !deleting.has(chat.id))
  const [changes, setChanges] = useState<Pending[]>([])
  const router = useRouter()
  const writing = useRef(0)
  const counter = useRef(0)
  const listChanged = () =>
    writing.current > 0 ? Promise.resolve() : router.invalidate()
  const chats = applyChanges(listed, changes)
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
  // Deletes waiting on their toast. The page closing or going to the background ends the wait, so each is sent then, with keepalive so it outlives the page, and their Undo toasts close (Undo would no longer work). iOS kills a backgrounded app without a pagehide, so visibilitychange to hidden is the signal there.
  const waitingDelete = useRef(new Set<string>())
  const undoToasts = useRef(new Set<string>())
  useEffect(() => {
    const send = () => {
      for (const id of waitingDelete.current)
        void deleteChat({
          data: { id },
          fetch: (input, init) => fetch(input, { ...init, keepalive: true }),
        }).catch(() => undefined)
      waitingDelete.current.clear()
      for (const id of undoToasts.current) toast.dismiss(id)
      undoToasts.current.clear()
    }
    const hide = () => {
      if (document.visibilityState === "hidden") send()
    }
    addEventListener("pagehide", send)
    document.addEventListener("visibilitychange", hide)
    return () => {
      removeEventListener("pagehide", send)
      document.removeEventListener("visibilitychange", hide)
    }
  }, [])
  const change = async (
    next: Patch,
    write: () => Promise<unknown>,
    failed: string
  ) => {
    const seq = (counter.current += 1)
    const drop = () => setChanges((shown) => dropChange(shown, seq))
    setChanges((shown) => addChange(shown, next, seq))
    const timer = setTimeout(drop, SHOWN_FOR)
    timers.current.add(timer)
    writing.current += 1
    const run = async () => {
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
    }
    await run().finally(() => {
      writing.current -= 1
    })
  }
  // One held delete for one chat or several: they leave the list at once, share one toast, and are sent together when it goes.
  const remove = (picked: ChatRef[]) => {
    const ids = picked.map(({ id }) => id)
    if (ids.length === 0) return
    const hide = (hidden: boolean) =>
      setDeleting((all) => {
        const next = new Set(all)
        for (const id of ids) {
          if (hidden) next.add(id)
          else next.delete(id)
        }
        return next
      })
    hide(true)
    ids.forEach(forget)
    const open = router.state.location.pathname
    if (ids.some((id) => open === `/c/${id}`))
      void router.navigate({ to: "/" }).then(focusNewPage)
    let undone = false
    ids.forEach((id) => waitingDelete.current.add(id))
    const toastId = toast(
      ids.length === 1 ? "Chat deleted" : `Deleted ${ids.length} chats`,
      {
        duration: UNDO_FOR,
        action: {
          label: "Undo",
          onAction: () => {
            undone = true
            ids.forEach((id) => waitingDelete.current.delete(id))
            hide(false)
          },
        },
        onDismiss: () => {
          undoToasts.current.delete(toastId)
          if (undone) return
          const sending = ids.filter((id) => waitingDelete.current.delete(id))
          if (sending.length === 0) return
          void (async () => {
            const results = await Promise.allSettled(
              sending.map((id) => deleteChat({ data: { id } }))
            )
            const failed = results.filter(({ status }) => status === "rejected")
            if (failed.length > 0)
              toast.error(
                failed.length === 1
                  ? "Couldn't delete the chat"
                  : `Couldn't delete ${failed.length} chats`
              )
            await router.invalidate()
            hide(false)
          })()
        },
      }
    )
    undoToasts.current.add(toastId)
  }
  const actions: Omit<ChatList, "chats"> = {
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
    delete: (chat) => remove([chat]),
    deleteMany: remove,
  }
  const list = { chats, ...actions }
  return (
    <ChatListContext value={list}>
      <ListChangedContext value={listChanged}>{children}</ListChangedContext>
    </ChatListContext>
  )
}
