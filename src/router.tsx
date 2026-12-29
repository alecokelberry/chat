// The app's router, made per request on the server and once in the browser. The CSP nonce comes from
// Start's context on the server and from the csp-nonce meta in the browser.
import { createRouter as createTanStackRouter } from "@tanstack/react-router"
import { getGlobalStartContext } from "@tanstack/react-start"

import { ErrorPage } from "@/components/error-page"
import { depthOf } from "@/lib/back-closes"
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
    // Not onto an entry a dialog added (src/lib/back-closes.ts): the page behind hasn't moved, and the router would set an
    // element it saw scroll before back to where it was, by its place in the page. A reopened phone sheet's scroller is
    // at the old one's place, so it went back to 0 as the sheet slid up and the sheet ended below the screen.
    scrollRestoration: ({ location }) => depthOf(location.state) === 0,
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
