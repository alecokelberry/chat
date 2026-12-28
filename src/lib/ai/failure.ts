// The two model failures worth finding fast, each logged as one object so
// Workers Logs can filter by field and Issues groups it by the Error. Only
// where it happened (event, model, the chat's agent name, HTTP status) and
// the Error: never message text, search words or page text.
import { APICallError } from "ai"

type Where = { model: string; agent: string }

const statusOf = (error: unknown) =>
  APICallError.isInstance(error) ? error.statusCode : undefined

/** A reply that failed: `error` is the Error itself (not wrapped in retries). */
export function logReplyFailure(error: unknown, where: Where) {
  console.error({
    event: "reply_failed",
    ...where,
    status: statusOf(error),
    error,
  })
}

/** The chat title's naming failed; best effort, so a warning. */
export function logTitleFailure(error: unknown, where: Where) {
  console.warn({
    event: "title_failed",
    ...where,
    status: statusOf(error),
    error,
  })
}
