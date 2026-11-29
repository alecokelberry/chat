// The one client for Keenable's API (docs.keenable.ai), shared by search.ts and read-page.ts: a POST with
// KEENABLE_API_KEY, a timeout joined to Stop, and `guarded`, which logs failures and throws a short WebToolError.
import { env } from "cloudflare:workers"

export class WebToolError extends Error {}

// Keenable's 402 means the month's free allowance is used up.
class KeenableError extends Error {
  constructor(readonly status: number) {
    super(`Keenable answered ${status}`)
  }
}

export async function keenable(
  path: "search" | "fetch",
  body: unknown,
  timeoutMs: number,
  abortSignal: AbortSignal | undefined
): Promise<unknown> {
  const signals = [AbortSignal.timeout(timeoutMs)]
  if (abortSignal !== undefined) signals.push(abortSignal)
  const response = await fetch(`https://api.keenable.ai/v1/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": env.KEENABLE_API_KEY,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.any(signals),
  })
  if (!response.ok) {
    await response.body?.cancel()
    throw new KeenableError(response.status)
  }
  return response.json()
}

export async function guarded<T>(
  what: string,
  messages: { used: string; failed: string },
  abortSignal: AbortSignal | undefined,
  run: () => Promise<T>
): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (abortSignal?.aborted === true) throw error
    console.error(
      `${what} failed:`,
      error instanceof Error ? error.message : String(error)
    )
    throw new WebToolError(
      error instanceof KeenableError && error.status === 402
        ? messages.used
        : messages.failed
    )
  }
}
