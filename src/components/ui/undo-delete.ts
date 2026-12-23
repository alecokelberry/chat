// Delete with Undo, shared by the chat list and the Budget: useUndoDelete hides a row, toasts with Undo, and deletes on the server only when the toast closes without Undo.
// The hidden ids are plain state, not useOptimistic: the toast outlives any transition, and a transition held open that long would hold every other update with it.
import { useCallback, useState } from "react"
import { useRouter } from "@tanstack/react-router"

import { toast } from "@/components/ui/toast"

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
  const hide = useCallback(
    (id: string, on: boolean) =>
      setHidden((all) => {
        const next = new Set(all)
        if (on) next.add(id)
        else next.delete(id)
        return next
      }),
    []
  )
  const remove = useCallback(
    (id: string) => {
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
              hide(id, false)
            }
            // Deleted rows stay hidden: a list that still holds one (a row this tab added, a load before the delete) must not bring it back.
            await router.invalidate().catch(() => undefined)
          })()
        },
      })
    },
    [hide, message, failed, run, router]
  )
  return { hidden, remove }
}
