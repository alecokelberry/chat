// While a dialog is open, the browser's Back (an iPhone's edge swipe) closes it instead of leaving the page behind it.
// Opening adds a history entry at the same address, marked with how many dialogs are open (a viewer over Search is 2);
// Back lands on an entry with fewer and closes the dialog that no longer fits. Closing another way takes its entry off again,
// unless the page already left it: a link inside a dialog should `replace`, so the entry becomes the page it goes to.
// A dialog opened from another (Search's Settings action, "Open chat" from a viewer) goes through useLeaveTo: it steps back out of the first, then opens, so no entry is left behind.
import { useEffect, useRef } from "react"
import { useRouter } from "@tanstack/react-router"

/** How many dialogs the history entry with this state was added for: 0 for a page. */
export const depthOf = (state: unknown) =>
  typeof state === "object" &&
  state !== null &&
  "overlays" in state &&
  typeof state.overlays === "number"
    ? state.overlays
    : 0

/** A Back that closing a dialog started and the browser hasn't finished: a dialog opening meanwhile waits for it. */
let popping: Promise<void> | null = null

export function useBackCloses(open: boolean, close: () => void) {
  const router = useRouter()
  const closer = useRef(close)
  useEffect(() => {
    closer.current = close
  })
  useEffect(() => {
    if (!open) return
    const { history } = router
    let cancelled = false
    let mine = 0
    let left = false
    let stop = () => {}
    const start = () => {
      if (cancelled) return
      mine = depthOf(history.location.state) + 1
      history.push(history.location.href, { overlays: mine })
      stop = history.subscribe(({ location, action }) => {
        // Only a step through history (Back, a swipe) closes it; a page changing behind it (a deleted open chat) doesn't.
        if (action.type === "PUSH" || action.type === "REPLACE") return
        if (left || depthOf(location.state) >= mine) return
        left = true
        closer.current()
      })
    }
    if (popping === null) start()
    else void popping.then(start)
    return () => {
      cancelled = true
      stop()
      if (mine === 0) return
      // After this commit, so a dialog that opens as this one closes is on top by then and keeps its entry.
      setTimeout(() => {
        // A layer above this one (a page inside it) that closes with it is still stepping back: wait for that, then pop this one's entry too.
        const pop = () => {
          if (left || depthOf(history.location.state) !== mine) return
          popping = new Promise<void>((resolve) => {
            const finish = () => {
              done()
              popping = null
              resolve()
            }
            const done = history.subscribe(({ action }) => {
              if (action.type !== "PUSH" && action.type !== "REPLACE") finish()
            })
            // A Back that goes nowhere never answers; don't hold the next dialog for it.
            setTimeout(finish, 1000)
          })
          history.back()
        }
        if (popping === null) pop()
        else void popping.then(pop)
      })
    }
  }, [open, router])
}

/**
 * Runs `go` (a navigation) from the page under every open dialog: steps back out of them first, so none leaves its entry
 * behind, then `go` adds the next page as a normal step forward. With no dialog open it just runs.
 */
export function useLeaveTo() {
  const router = useRouter()
  /** Whether it stepped back (the open dialogs then close themselves); false when none was open and `go` already ran. */
  return (go: () => void): boolean => {
    const { history } = router
    const depth = depthOf(history.location.state)
    if (depth === 0) {
      go()
      return false
    }
    const stop = history.subscribe(({ action }) => {
      if (action.type === "PUSH" || action.type === "REPLACE") return
      stop()
      go()
    })
    history.go(-depth)
    return true
  }
}
