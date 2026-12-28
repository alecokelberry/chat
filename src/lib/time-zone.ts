// The browser's IANA time zone, saved in a cookie as the theme is (theme.ts) so the server can render the owner's hour in the first paint.
import { createIsomorphicFn } from "@tanstack/react-start"
import { getRequestHeader } from "@tanstack/react-start/server"

const COOKIE = "tz"
const SAVED = new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_+/-]{1,64})(?:;|$)`)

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
