// A chat at /c/<id>: thread and composer (src/components/chat/chat.tsx) beside the sidebar.
// A new chat's first message arrives in history state, is sent once, then cleared.
// An id not in the chat list and not started in this tab shows Not found.
import { Suspense, useCallback, useRef, useState } from "react"
import {
  createFileRoute,
  useLocation,
  useNavigate,
} from "@tanstack/react-router"
import { EllipsisIcon } from "lucide-react"

import {
  Chat,
  ChatHeaderBar,
  ChatPage,
  type FirstMessage,
} from "@/components/chat/chat"
import { ChatMenuContent, RenameField } from "@/components/chat/chat-actions"
import { useChatList, type ChatRef } from "@/components/chat/chat-list"
import { NotFoundPage } from "@/components/error-page"
import { Button } from "@/components/ui/button"
import { HeaderTitle, HeaderTitleEdit } from "@/components/ui/header-title"
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CHAT_ID } from "@/lib/chat/id"
import { isLoaded, messagesUrl, preload } from "@/lib/chat/messages-cache"
import { pageTitle } from "@/lib/utils"

declare module "@tanstack/react-router" {
  interface HistoryState {
    firstMessage?: FirstMessage
  }
}

export const Route = createFileRoute("/_app/c/$id")({
  ssr: "data-only",
  loader: async ({ params, parentMatchPromise }) => {
    const { loaderData } = await parentMatchPromise
    const chat = loaderData?.chats.find((listed) => listed.id === params.id)
    if (chat !== undefined) preload(chat.id)
    return { title: chat?.title ?? null, listed: chat !== undefined }
  },
  head: ({ params, loaderData }) => ({
    links:
      loaderData?.listed === true && !isLoaded(params.id)
        ? [
            {
              rel: "preload",
              as: "fetch",
              href: messagesUrl(params.id),
              crossOrigin: "anonymous",
            },
          ]
        : [],
    meta: [
      {
        title: CHAT_ID.test(params.id)
          ? pageTitle(loaderData?.title ?? "New chat")
          : pageTitle("Not found"),
      },
    ],
  }),
  component: ChatScreen,
})

function ChatScreen() {
  const { id } = Route.useParams()
  const chat = useChatList().chats.find((listed) => listed.id === id)
  const startedHere = useRef<string>(null)
  const starting = useLocation({
    select: (l) => l.state.firstMessage !== undefined,
  })
  if (starting) startedHere.current = id
  if (!CHAT_ID.test(id)) return <NotFoundPage />
  if (chat === undefined && startedHere.current !== id)
    return (
      <>
        {/* React hoists it into <head>, over the route's "New chat". */}
        <title>{pageTitle("Not found")}</title>
        <NotFoundPage />
      </>
    )
  return (
    <ChatPage>
      {chat !== undefined && <ChatHeader key={id} chat={chat} />}
      <Suspense>
        <RoutedChat key={id} id={id} />
      </Suspense>
    </ChatPage>
  )
}

function ChatHeader({ chat }: { chat: ChatRef }) {
  const [renaming, setRenaming] = useState(false)
  const actions = useRef<HTMLButtonElement>(null)
  return (
    <ChatHeaderBar>
      {renaming ? (
        <HeaderTitleEdit>
          <RenameField
            chat={chat}
            onClose={() => setRenaming(false)}
            returnFocus={actions}
          />
        </HeaderTitleEdit>
      ) : (
        chat.title !== null && <HeaderTitle>{chat.title}</HeaderTitle>
      )}
      <div className="pointer-events-auto absolute end-4 bottom-0 flex h-header items-center">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                ref={actions}
                variant="glass"
                size="glass"
                aria-label="Chat actions"
              />
            }
          >
            <EllipsisIcon aria-hidden />
          </DropdownMenuTrigger>
          <ChatMenuContent chat={chat} onRename={() => setRenaming(true)} />
        </DropdownMenu>
      </div>
    </ChatHeaderBar>
  )
}

function RoutedChat({ id }: { id: string }) {
  const firstMessage = useLocation({ select: (l) => l.state.firstMessage })
  const navigate = useNavigate()
  const onFirstSent = useCallback(
    () => void navigate({ to: ".", replace: true, state: {} }),
    [navigate]
  )
  return <Chat id={id} firstMessage={firstMessage} onFirstSent={onFirstSent} />
}
