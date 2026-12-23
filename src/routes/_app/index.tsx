// New chat at /: the page (src/components/chat/new-chat.tsx), whose first
// send makes the chat: a fresh id, the whole question handed over in memory
// (src/lib/chat/first-question.ts), then /c/<id>, which sends it once it's
// connected (src/routes/_app/c.$id.tsx). The id is picked as the page opens, and the
// layout connects to that chat's agent then (src/components/chat/warm-agent.tsx);
// a press of Send waits for that socket to exist, so a question can't die with this page.
// The chat screen's code loads once the browser is idle (src/routes/_app/route.tsx), or
// sooner, as the composer takes focus: the router keeps this page up until that code is
// in, so a send that beat it would look like nothing happened (#482).
import { useState } from "react"
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router"

import { NewChat } from "@/components/chat/new-chat"
import { useWarmChat } from "@/components/chat/warm-agent"
import { handOff } from "@/lib/chat/first-question"
import { pageTitle } from "@/lib/utils"

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: pageTitle("New chat") }] }),
  component: SavedNewChat,
})

function SavedNewChat() {
  const navigate = useNavigate()
  const router = useRouter()
  // The chat this page will start, picked as it opens so its connection
  // can open before the first send (warm-agent.tsx).
  const [id] = useState(() => crypto.randomUUID())
  const connected = useWarmChat(id)
  return (
    <NewChat
      isPrivate={false}
      connecting={!connected}
      onWriting={() =>
        void router.loadRouteChunk(router.routesById["/_app/c/$id"])
      }
      onSend={(text, files, model) => {
        handOff(id, text, files, model)
        void navigate({ to: "/c/$id", params: { id } })
      }}
    />
  )
}
