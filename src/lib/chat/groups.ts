// The sidebar's groups: Pinned, then Today, Yesterday, Previous 7 days and Older by the chat's
// calendar day in the browser's time zone. groupByDay gives the Library's files the same groups.

const DAYS = ["Today", "Yesterday", "Previous 7 days"] as const

const GROUPS = ["Pinned", ...DAYS, "Older"] as const

type Group = (typeof GROUPS)[number]

function midnight(now: number, days: number): number {
  const day = new Date(now)
  day.setHours(0, 0, 0, 0)
  day.setDate(day.getDate() - days)
  return day.getTime()
}

export const CHAT_SORTS = ["updatedAt", "createdAt"] as const

export type ChatSort = (typeof CHAT_SORTS)[number]

export const isChatSort = (value: unknown): value is ChatSort =>
  CHAT_SORTS.some((sort) => sort === value)

type Dated = { pinned: boolean; updatedAt: number; createdAt: number }

export function sortChats<T extends Dated>(
  chats: readonly T[],
  by: ChatSort
): T[] {
  return chats.toSorted(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b[by] - a[by]
  )
}

function dayOf(at: number, now: number): Group {
  const starts = [midnight(now, 0), midnight(now, 1), midnight(now, 7)]
  return DAYS[starts.findIndex((start) => at >= start)] ?? "Older"
}

export function groupChats<T extends Dated>(
  chats: readonly T[],
  now: number,
  by: ChatSort = "updatedAt"
): { label: Group; chats: T[] }[] {
  const groupOf = (chat: T): Group =>
    chat.pinned ? "Pinned" : dayOf(chat[by], now)
  return GROUPS.map((label) => ({
    label,
    chats: chats.filter((chat) => groupOf(chat) === label),
  })).filter((group) => group.chats.length > 0)
}

export function groupByDay<T>(
  items: readonly T[],
  at: (item: T) => number,
  now: number
): { label: Group; items: T[] }[] {
  return GROUPS.map((label) => ({
    label,
    items: items.filter((item) => dayOf(at(item), now) === label),
  })).filter((group) => group.items.length > 0)
}
