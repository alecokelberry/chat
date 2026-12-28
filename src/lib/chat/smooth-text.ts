// An even reveal for a streaming reply, in the browser: NVIDIA sends text in bursts, so the backlog drains
// over about CATCH_UP_MS, never slower than MIN_CHARS_PER_SECOND, a whole word at a time. React renders
// only when the shown text reaches a new word.
import { useEffect, useRef, useState } from "react"

const CATCH_UP_MS = 250
const MIN_CHARS_PER_SECOND = 160
const MAX_WORD = 24

export function advanceReveal(
  position: number,
  length: number,
  elapsedMs: number
): number {
  const backlog = length - position
  if (backlog <= 0) return length
  // A frame's timestamp can be older than the `performance.now()` the loop started from, so a negative step would walk the reveal back a word.
  if (elapsedMs <= 0) return position
  const step = Math.max(
    (backlog * elapsedMs) / CATCH_UP_MS,
    (MIN_CHARS_PER_SECOND * elapsedMs) / 1000
  )
  return Math.min(length, position + step)
}

export function revealedText(text: string, position: number): string {
  return text.slice(0, revealedEnd(text, position))
}

function revealedEnd(text: string, position: number): number {
  const end = Math.floor(position)
  if (end >= text.length) return text.length
  if (end <= 0) return 0
  const rest = text.slice(end, end + MAX_WORD + 1)
  const space = rest.search(/\s/)
  if (space !== -1) return end + space
  return rest.length <= MAX_WORD ? text.length : end
}

export function useSmoothText(
  text: string,
  { streaming, stopped }: { streaming: boolean; stopped: boolean }
) {
  const [position, setPosition] = useState(() => (streaming ? 0 : text.length))
  const positionRef = useRef(position)

  useEffect(() => {
    if (stopped || positionRef.current >= text.length) {
      // The state moves too: a stopped reply's `stopped` turns false once a
      // newer message exists, and it must keep showing all of its text.
      positionRef.current = text.length
      setPosition(text.length)
      return
    }
    let frame = 0
    let last = performance.now()
    let shown = revealedEnd(text, positionRef.current)
    const tick = (now: number) => {
      positionRef.current = advanceReveal(
        positionRef.current,
        text.length,
        now - last
      )
      last = now
      const next = revealedEnd(text, positionRef.current)
      if (next !== shown || positionRef.current >= text.length) {
        shown = next
        setPosition(positionRef.current)
      }
      if (positionRef.current < text.length) {
        frame = requestAnimationFrame(tick)
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [text, stopped])

  const done = stopped || position >= text.length
  return { text: done ? text : revealedText(text, position), done }
}
