// The chat list's pending pins and renames, as pure functions (used by ChatListProvider).
// A change shows over the loaded list until its write has finished and a load has its values: a load read before that can hold them by chance (pin, unpin) and would flick the row.
// The router drops a load still on its way when the next begins, so a load landing after the write finished began after it.
import type { ChatSummary } from "@/lib/chat/store"

/** What a change sets on a chat. */
export type Patch = Pick<ChatSummary, "id"> & Partial<ChatSummary>

/** A change on screen: `seq` names it, `finished` says its write is done. */
export type Pending = { seq: number; patch: Patch; finished: boolean }

/** Whether `chat` already has everything in `patch`. */
function has(chat: ChatSummary, patch: Patch): boolean {
  const fields: Record<string, unknown> = chat
  return Object.entries(patch).every(([key, value]) => fields[key] === value)
}

/** `pending` with a new change; it replaces an older change to the same
 *  field of the same chat. */
export function addChange(
  pending: Pending[],
  patch: Patch,
  seq: number
): Pending[] {
  const fields = Object.keys(patch).filter((key) => key !== "id")
  return [
    ...pending.filter(
      (other) =>
        other.patch.id !== patch.id ||
        !fields.some((field) => field in other.patch)
    ),
    { seq, patch, finished: false },
  ]
}

/** `pending` once change `seq`'s write has finished. */
export function finishChange(pending: Pending[], seq: number): Pending[] {
  return pending.map((change) =>
    change.seq === seq ? { ...change, finished: true } : change
  )
}

/** `pending` without change `seq`. */
export function dropChange(pending: Pending[], seq: number): Pending[] {
  return pending.filter((change) => change.seq !== seq)
}

/** `pending` after a load landed with the list `loaded`: a change goes
 *  when its chat is gone, or when its write has finished and the list has
 *  its values. The same array when none goes. */
export function afterLoad(
  pending: Pending[],
  loaded: ChatSummary[]
): Pending[] {
  const waiting = pending.filter(({ patch, finished }) => {
    const chat = loaded.find(({ id }) => id === patch.id)
    if (chat === undefined) return false
    return !(finished && has(chat, patch))
  })
  return waiting.length === pending.length ? pending : waiting
}

/** The list with the changes applied, sorted the way the server sorts it
 *  (listChats): pins first, then latest activity, then id. */
export function applyChanges(
  chats: ChatSummary[],
  pending: Pending[]
): ChatSummary[] {
  if (pending.length === 0) return chats
  return chats
    .map((chat) =>
      pending.reduce<ChatSummary>(
        (shown, { patch }) =>
          patch.id === shown.id ? { ...shown, ...patch } : shown,
        chat
      )
    )
    .toSorted(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.updatedAt - a.updatedAt ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    )
}
