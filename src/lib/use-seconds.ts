// Whole seconds since the component mounted, for the waiting line and a running step.
import { useEffect, useState } from "react"

export function useSeconds() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const id = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000
    )
    return () => window.clearInterval(id)
  }, [])
  return seconds
}
