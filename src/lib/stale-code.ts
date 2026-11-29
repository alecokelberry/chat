// Recovery for a tab left open across a deploy: the old page asks for a lazy chunk (math, code highlighting, Settings, sign-out)
// whose hashed file the new deploy replaced. Vite fires `vite:preloadError` for a failed dynamic import, and the router's error page
// sees the same error; both call `reloadOnce`, which reloads to fetch the new build, at most once per window so a chunk that stays
// missing shows the error page instead of a reload loop. The guard is a timestamp in sessionStorage; with no storage, it never reloads.

const KEY = "stale-code-reload"
export const RELOAD_WINDOW_MS = 30_000

const STALE_CHUNK =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i

export function isStaleChunkError(error: unknown) {
  return error instanceof Error && STALE_CHUNK.test(error.message)
}

type Guard = Pick<Storage, "getItem" | "setItem">

/** Whether a reload is allowed now; records it when so. */
export function mayReload(
  storage: Guard | undefined,
  now: number,
  windowMs = RELOAD_WINDOW_MS
) {
  try {
    if (!storage) return false
    const last = Number(storage.getItem(KEY))
    if (Number.isFinite(last) && last > 0 && now - last < windowMs) return false
    storage.setItem(KEY, String(now))
    return true
  } catch {
    return false
  }
}

function sessionStore() {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}

/** Reloads the page once for stale code; false when it already did lately. */
export function reloadOnce() {
  if (!mayReload(sessionStore(), Date.now())) return false
  window.location.reload()
  return true
}

let installed = false

export function listenForStaleCode() {
  if (installed || typeof window === "undefined") return
  installed = true
  // No preventDefault: the import keeps rejecting, so its caller sees one clear error until the reload lands.
  window.addEventListener("vite:preloadError", () => void reloadOnce())
}
