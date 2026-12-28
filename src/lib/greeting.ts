// The new chat's heading: "Good morning, Alec" by the owner's clock. The server renders the hour in the time zone the
// browser saved in a cookie (as the theme is, theme.ts); before there is one it says "Hi" and the browser fixes it once.
import { createIsomorphicFn } from "@tanstack/react-start"
import { getRequestHeader } from "@tanstack/react-start/server"

/** The greeting for an hour (0 to 23) in the owner's zone, or "Hi" when the hour isn't known; the first word of `name` follows, if there is one. */
export function greeting(hour: number | undefined, name: string) {
  const word =
    hour === undefined
      ? "Hi"
      : hour >= 5 && hour < 12
        ? "Good morning"
        : hour >= 12 && hour < 18
          ? "Good afternoon"
          : "Good evening"
  const first = name.trim().split(/\s+/)[0] ?? ""
  return first === "" ? word : `${word}, ${first}`
}

const COOKIE = "tz"
const SAVED = new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_+/-]{1,64})(?:;|$)`)

/** The hour (0 to 23) it is in `zone`, or undefined when there's no zone or it isn't a real one. */
export function hourIn(zone: string | undefined, now = new Date()) {
  if (zone === undefined) return undefined
  try {
    const hour = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: zone,
    }).format(now)
    return Number(hour)
  } catch {
    return undefined
  }
}

const parse = (cookie: string) => SAVED.exec(cookie)?.[1]

export const savedTimeZone = createIsomorphicFn()
  .server(() => parse(getRequestHeader("cookie") ?? ""))
  .client(() => parse(document.cookie))

export const browserTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone

export function saveTimeZone(zone: string) {
  // oxlint-disable-next-line unicorn/no-document-cookie -- one value; the Cookie Store API isn't in Safari before 18.4
  document.cookie = `${COOKIE}=${zone}; path=/; max-age=31536000; samesite=lax`
}
