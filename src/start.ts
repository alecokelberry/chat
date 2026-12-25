// Start's global setup: every response gets the security headers below and a strict CSP (a script runs only
// with this response's nonce or when loaded by one that did), the nonce handed on through Start's context.
import { createMiddleware, createStart } from "@tanstack/react-start"

const STATIC_HEADERS = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
}

/** Images only from the app (a model steered by a search result could point one at another site); inline
 *  styles allowed for ui-sdk, math and highlighting; connect-src 'self' covers the chat's WebSocket. */
export function contentSecurityPolicy(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ")
}

function newNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
}

const securityHeaders = createMiddleware().server(async ({ next }) => {
  const nonce = newNonce()
  const result = await next({ context: { nonce } })
  const headers = result.response.headers
  headers.set("Content-Security-Policy", contentSecurityPolicy(nonce))
  for (const [name, value] of Object.entries(STATIC_HEADERS)) {
    headers.set(name, value)
  }
  return result
})

export const startInstance = createStart(() => ({
  requestMiddleware: [securityHeaders],
}))
