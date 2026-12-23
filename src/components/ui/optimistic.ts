// Two helpers for changes the page shows before the server has them (rename, pin, Budget add and edit; Delete with Undo), shared by the chat list and the Budget.
// useChange runs a write as a React transition: the caller's useOptimistic update shows at once, the write runs, the router reloads, and React drops the shown value once that load has landed, so a row never flicks back.
// useUndoDelete hides a row, toasts with Undo, and deletes on the server only when the toast closes without Undo. Its hidden ids are plain state, not useOptimistic: the toast outlives any transition, and a transition held open that long would hold every other update with it.
import { startTransition, useCallback, useRef, useState } from "react"
import { useRouter } from "@tanstack/react-router"

import { toast } from "@/components/ui/toast"

/** `change(show, write, failed)` runs `show` (a useOptimistic update) and then `write`; a failed write shows `failed` and the shown value goes back by itself. `writing` counts the writes in flight. */
export function useChange() {
  const router = useRouter()
  const writing = useRef(0)
  const change = useCallback(
    (show: () => void, write: () => Promise<unknown>, failed: string) => {
      startTransition(async () => {
        writing.current += 1
        try {
          show()
          try {
            await write()
          } catch {
            toast.error(failed)
            return
          }
          // Held until the list has loaded, so the change's own broadcast landing meanwhile doesn't start a second load.
          await router.invalidate({ sync: true })
        } finally {
          writing.current -= 1
        }
      })
    },
    [router]
  )
  return [change, writing] as const
}

/** Delete with Undo for rows with a string id: `hidden` holds the ids to leave out of the list, `remove(id)` hides one and offers Undo. */
export function useUndoDelete({
  message,
  failed,
  run,
}: {
  message: string
  failed: string
  run: (id: string) => Promise<unknown>
}) {
  const router = useRouter()
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const hide = (id: string, on: boolean) =>
    setHidden((all) => {
      const next = new Set(all)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const remove = (id: string) => {
    hide(id, true)
    let undone = false
    toast(message, {
      action: {
        label: "Undo",
        onAction: () => {
          undone = true
          hide(id, false)
        },
      },
      onDismiss: () => {
        if (undone) return
        void (async () => {
          try {
            await run(id)
          } catch {
            toast.error(failed)
          }
          // The row stays hidden until the list has loaded without it (or, after a failure, with it).
          await router.invalidate()
          hide(id, false)
        })()
      },
    })
  }
  return { hidden, remove }
}
