// The phone drawer's selected chats, as pure functions (used by the chat list's selection mode).
// `null` is "not selecting"; a set (maybe empty) is selection mode with those ids ticked.

/** `selected` with `id` ticked, or unticked if it was ticked. */
export function toggleId(
  selected: ReadonlySet<string>,
  id: string
): ReadonlySet<string> {
  const next = new Set(selected)
  if (!next.delete(id)) next.add(id)
  return next
}

/** The chats in `chats` that are ticked, in list order. A chat that left the list (deleted in another tab) is no longer ticked. */
export function pickedChats<Chat extends { id: string }>(
  chats: readonly Chat[],
  selected: ReadonlySet<string> | null
): Chat[] {
  if (selected === null) return []
  return chats.filter(({ id }) => selected.has(id))
}
