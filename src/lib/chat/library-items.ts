// What the Library's page and its server share: item shape, tabs, orders, page size and file URLs.
// Apart from library.ts so a page that only names a tab never loads Drizzle.

export const ATTACHMENT_KINDS = ["image", "pdf", "text"] as const
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number]

export type LibraryItem = {
  seq: number
  chatId: string
  messageId: string
  part: number
  name: string
  kind: AttachmentKind
  size: number
  at: number
}

type LibraryCursor = { at: number; seq: number }

export const LIBRARY_TABS = ["all", "images", "files"] as const
export type LibraryTab = (typeof LIBRARY_TABS)[number]

export const LIBRARY_ORDERS = ["newest", "oldest"] as const
export type LibraryOrder = (typeof LIBRARY_ORDERS)[number]

export type LibraryQuery = {
  tab: LibraryTab
  name: string
  order: LibraryOrder
  cursor?: LibraryCursor
}

export const LIBRARY_PAGE = 60

export const downloadName = (item: Pick<LibraryItem, "name" | "kind">) =>
  item.kind === "pdf" ? `${item.name}.txt` : item.name

export const fileUrl = (item: LibraryItem) =>
  `/api/chats/${item.chatId}/files/${item.messageId}/${item.part}?v=${item.seq}`

export const oneOf = <T extends string>(values: readonly T[], value: unknown) =>
  values.find((known) => known === value)

/** Where Search opens on Files: a tab and a file name, as a /library link carried them. */
export type FilesSeed = { tab?: LibraryTab; q?: string }

export const parseFilesSeed = (
  search: Record<string, unknown>,
  nameMax: number
): FilesSeed => ({
  tab: oneOf(LIBRARY_TABS, search.tab),
  q:
    typeof search.q === "string" && search.q !== ""
      ? search.q.slice(0, nameMax)
      : undefined,
})

/** The file's bytes; throws when the request fails, so an error page is never taken for the file. */
export async function fetchFile(item: LibraryItem) {
  const response = await fetch(fileUrl(item))
  if (!response.ok) throw new Error(`File request failed: ${response.status}`)
  return response.blob()
}
