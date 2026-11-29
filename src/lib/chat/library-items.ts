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

export const stepAround = (at: number, step: number, length: number) =>
  length === 0 ? 0 : (((at + step) % length) + length) % length

export const downloadName = (item: Pick<LibraryItem, "name" | "kind">) =>
  item.kind === "pdf" ? `${item.name}.txt` : item.name

export const fileUrl = (item: LibraryItem) =>
  `/api/chats/${item.chatId}/files/${item.messageId}/${item.part}?v=${item.seq}`
