// A private chat at /private: a new chat's page with Private on, on an agent that keeps nothing. Its id lives only
// in this page's memory, so leaving any way ends it for good.
import { Suspense, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"

import {
  Chat,
  ChatHeaderBar,
  ChatPage,
  type FirstMessage,
} from "@/components/chat/chat"
import { NewChat } from "@/components/chat/new-chat"
import { HeaderTitle } from "@/components/ui/header-title"
import { handOffFiles } from "@/lib/chat/attachments"
import { newPrivateChatId } from "@/lib/chat/id"
import { pageTitle } from "@/lib/utils"

export const Route = createFileRoute("/_app/private")({
  head: () => ({ meta: [{ title: pageTitle("Private chat") }] }),
  component: PrivateChat,
})

function PrivateChat() {
  const [id] = useState(newPrivateChatId)
  const [first, setFirst] = useState<FirstMessage>()
  if (first === undefined)
    return (
      <NewChat
        isPrivate
        onSend={(text, files, model) => {
          handOffFiles(id, files)
          setFirst({ text, model, files: files.length })
        }}
      />
    )
  return (
    <ChatPage>
      <ChatHeaderBar>
        <HeaderTitle>Private chat</HeaderTitle>
      </ChatHeaderBar>
      <Suspense>
        <Chat id={id} firstMessage={first} isPrivate />
      </Suspense>
    </ChatPage>
  )
}
