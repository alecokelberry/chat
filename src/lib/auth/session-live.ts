// Whether a signed-in session is still good right now. A chat's socket is let in once, when it connects
// (src/lib/chat/route.ts), so the chat asks again with this while the socket stays open.
export async function sessionLive(
  db: D1Database,
  sessionId: string,
  now = Date.now()
): Promise<boolean> {
  const { results } = await db
    .prepare('select "expiresAt" from "session" where "id" = ?')
    .bind(sessionId)
    .all<{ expiresAt: string | number }>()
  const expiresAt = results[0]?.expiresAt
  return expiresAt !== undefined && new Date(expiresAt).getTime() > now
}
