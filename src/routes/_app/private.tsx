// A private chat at /private: a new chat's page with Private on, on an agent that keeps nothing. Its id lives only
// in this page's memory, so leaving any way ends it for good.
import { Suspense, useState } from "react"
import { createFileRoute } from "@tanstack/react-router"

import { Chat, ChatHeaderBar, ChatPage } from "@/components/chat/chat"
import { NewChat } from "@/components/chat/new-chat"
import { HeaderTitle } from "@/components/ui/header-title"
import { handOff } from "@/lib/chat/first-question"
import { newPrivateChatId } from "@/lib/chat/id"
import { pageTitle } from "@/lib/utils"

export const Route = createFileRoute("/_app/private")({
  head: () => ({ meta: [{ title: pageTitle("Private chat") }] }),
  component: PrivateChat,
})

function PrivateChat() {
  const [id] = useState(newPrivateChatId)
  const [started, setStarted] = useState(false)
  if (!started)
    return (
      <NewChat
        isPrivate
        onSend={(text, files, model) => {
          handOff(id, text, files, model)
          setStarted(true)
        }}
      />
    )
  return (
    <ChatPage>
      <ChatHeaderBar>
        <HeaderTitle note="Not saved, and gone when you leave.">
          Private chat
        </HeaderTitle>
      </ChatHeaderBar>
      <Suspense>
        <Chat id={id} isPrivate />
      </Suspense>
    </ChatPage>
  )
}
