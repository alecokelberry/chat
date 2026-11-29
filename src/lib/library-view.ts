// How the Library shows its files (grid or list, newest or oldest first), kept in a cookie so the server
// renders the saved view with no flash.
import { createIsomorphicFn } from "@tanstack/react-start"
import { getRequestHeader } from "@tanstack/react-start/server"

import { LIBRARY_ORDERS, type LibraryOrder } from "@/lib/chat/library-items"

export const LIBRARY_VIEWS = ["grid", "list"] as const
export type LibraryView = (typeof LIBRARY_VIEWS)[number]

export type LibraryLook = { view: LibraryView; order: LibraryOrder }

const COOKIE = "library"
const SAVED = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\w+)\\.(\\w+)(?:;|$)`)

export function lookIn(cookie: string): LibraryLook {
  const [, view, order] = SAVED.exec(cookie) ?? []
  return {
    view: LIBRARY_VIEWS.find((known) => known === view) ?? "grid",
    order: LIBRARY_ORDERS.find((known) => known === order) ?? "newest",
  }
}

export const libraryLook = createIsomorphicFn()
  .server(() => lookIn(getRequestHeader("cookie") ?? ""))
  .client(() => lookIn(document.cookie))

export function saveLibraryLook({ view, order }: LibraryLook) {
  // oxlint-disable-next-line unicorn/no-document-cookie -- two words; the Cookie Store API isn't in Safari before 18.4
  document.cookie = `${COOKIE}=${view}.${order}; path=/; max-age=31536000; samesite=lax`
}
