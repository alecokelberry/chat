// The app's router, made per request on the server and once in the browser. The CSP nonce comes from
// Start's context on the server and from the csp-nonce meta in the browser.
import { createRouter as createTanStackRouter } from "@tanstack/react-router"
import { getGlobalStartContext } from "@tanstack/react-start"

import { ErrorPage } from "@/components/error-page"
import { listenForStaleCode } from "@/lib/stale-code"
import { routeTree } from "./routeTree.gen"

function cspNonce(): string | undefined {
  if (typeof document === "undefined") {
    try {
      return getGlobalStartContext()?.nonce
    } catch {
      return undefined
    }
  }
  return (
    document
      .querySelector('meta[property="csp-nonce"]')
      ?.getAttribute("content") ?? undefined
  )
}

export function getRouter() {
  listenForStaleCode()
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: ErrorPage,
    ssr: { nonce: cspNonce() },
  })

  return router
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
