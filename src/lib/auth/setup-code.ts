// The setup code travels in a short-lived cookie scoped to the one passkey request that checks it, not in
// a URL, so it stays out of request logs. /setup writes it; resolveUser (server.ts) reads it with ctx.getCookie.
export const SETUP_COOKIE = "setup_code"
const SETUP_COOKIE_PATH = "/api/auth/passkey/generate-register-options"

export function setupCookie(code: string): string {
  return `${SETUP_COOKIE}=${encodeURIComponent(code)}; Path=${SETUP_COOKIE_PATH}; Max-Age=120; SameSite=Strict; Secure`
}

export function clearSetupCookie(): string {
  return `${SETUP_COOKIE}=; Path=${SETUP_COOKIE_PATH}; Max-Age=0; SameSite=Strict; Secure`
}
