// The setup code travels in a short-lived cookie scoped to the one passkey request that checks it, not in
// a URL, so it stays out of request logs. /setup writes it; resolveUser (server.ts) reads it.
export const SETUP_COOKIE = "setup_code"
const SETUP_COOKIE_PATH = "/api/auth/passkey/generate-register-options"

export function setupCookie(code: string): string {
  return `${SETUP_COOKIE}=${encodeURIComponent(code)}; Path=${SETUP_COOKIE_PATH}; Max-Age=120; SameSite=Strict; Secure`
}

export function clearSetupCookie(): string {
  return `${SETUP_COOKIE}=; Path=${SETUP_COOKIE_PATH}; Max-Age=0; SameSite=Strict; Secure`
}

/** The code a Cookie header carries, or null when it carries none. */
export function readSetupCode(cookieHeader: string | null): string | null {
  for (const part of (cookieHeader ?? "").split(";")) {
    const at = part.indexOf("=")
    if (at === -1 || part.slice(0, at).trim() !== SETUP_COOKIE) continue
    try {
      return decodeURIComponent(part.slice(at + 1).trim())
    } catch {
      return null
    }
  }
  return null
}
