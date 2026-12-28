// What a finished reply does besides sending: save the time of a stopped one, name the chat, then index the turn. The first two are best effort, so a D1 error in either still leaves the index written (an unwritten turn stays missing from Search and the Library for good).
type Steps = {
  saveTime: () => Promise<void>
  name: () => Promise<void>
  index: () => Promise<void>
}

export async function afterReply({ saveTime, name, index }: Steps) {
  for (const step of [saveTime, name]) {
    try {
      await step()
    } catch (error) {
      console.error("Couldn't finish a reply's time or the chat's name", error)
    }
  }
  await index()
}

/** The chat as it stood when the reply `replyId` ended: the next question may have arrived since, and it isn't this turn's. */
export function upToReply<T extends { id: string }>(
  messages: readonly T[],
  replyId: string
): T[] {
  const end = messages.findIndex((message) => message.id === replyId)
  return end === -1 ? [...messages] : messages.slice(0, end + 1)
}

/** A title from the first question, for a chat whose reply failed or was stopped before any words: its first line, cut at a word. */
export function questionTitle(question: string): string | null {
  const line = (question.split("\n").find((one) => one.trim() !== "") ?? "")
    .replace(/\s+/g, " ")
    .trim()
  if (line === "") return null
  if (line.length <= 60) return line
  const cut = line.slice(0, 60)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 20)).trimEnd()}…`
}
