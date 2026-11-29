// Media queries read in script for what a part renders: null on the server and while hydrating.
// usePhone is Tailwind's `max-md`; useStandalone is the installed Home Screen app.
import { useSyncExternalStore } from "react"

function useMediaQuery(media: string): boolean | null {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(media)
      query.addEventListener("change", onChange)
      return () => query.removeEventListener("change", onChange)
    },
    () => window.matchMedia(media).matches,
    () => null
  )
}

export const usePhone = () => useMediaQuery("(width < 48rem)")

export const useStandalone = () => useMediaQuery("(display-mode: standalone)")
