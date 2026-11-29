// The pages for a thrown error and an unknown address, centered in the room the page has.
// TanStack Router renders them in place of the page that failed; the error's details go to the log, never the page.
import { useEffect } from "react"
import type * as React from "react"
import {
  Link,
  useMatch,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { isStaleChunkError, reloadOnce } from "@/lib/stale-code"
import { cn } from "@/lib/utils"

function Notice({
  title,
  children,
  actions,
}: {
  title: string
  children: string
  actions: React.ReactNode
}) {
  const inShell = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.status === "success",
  })
  return (
    // Solid, like the chat shell: iOS Home Screen apps blur a see-through top edge.
    <main
      id="main"
      tabIndex={-1}
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-4 bg-background p-12 safe-area text-center outline-hidden",
        inShell === true ? "min-h-0" : "min-h-dvh"
      )}
    >
      <div className="flex max-w-sm flex-col items-center gap-2">
        <h1 className="text-base font-medium">{title}</h1>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
      <div className="flex gap-2">{actions}</div>
    </main>
  )
}

function NewChatButton() {
  return (
    <Button variant="outline" render={<Link to="/" />}>
      New Chat
    </Button>
  )
}

function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter()
  console.error("Page error:", error)
  // A lazy chunk from before a deploy: reload once for the new build (the second time, the page below shows).
  useEffect(() => {
    if (isStaleChunkError(error)) reloadOnce()
  }, [error])
  return (
    <Notice
      title="Something went wrong."
      actions={
        <>
          <Button variant="primary" onClick={() => void router.invalidate()}>
            Try again
          </Button>
          <NewChatButton />
        </>
      }
    >
      This page hit an error. Try again, or start a new chat.
    </Notice>
  )
}

function NotFoundPage() {
  return (
    <Notice title="Not found." actions={<NewChatButton />}>
      This page or chat doesn&apos;t exist, or it was removed.
    </Notice>
  )
}

export { ErrorPage, NotFoundPage }
