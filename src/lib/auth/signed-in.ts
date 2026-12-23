// The signed-in guard for server functions: put `signedIn` in a function's `.middleware([...])` and its
// handler gets `context.userId`; a signed-out call is refused before the handler runs, with a redirect to
// /sign-in. A page loader follows that redirect; for a call from a component (Search, Usage, a save), the
// client side below sends the browser to /sign-in, since the redirect is only followed for loaders. Where a
// function answers a signed-out caller itself, it skips this: getApp and getSession (the layout and
// /sign-in ask before anyone is signed in), getSignIn (no session), and getCustomizeNow (Settings needs
// a read past Better Auth's cookie cache, which this doesn't do).
import { isRedirect, redirect } from "@tanstack/react-router"
import { createMiddleware } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"

import { readSession } from "@/lib/auth/server"

export const signedIn = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    try {
      return await next()
    } catch (error) {
      if (isRedirect(error) && window.location.pathname !== "/sign-in")
        window.location.assign("/sign-in")
      throw error
    }
  })
  .server(async ({ next }) => {
    const session = await readSession(getRequest().headers)
    if (session === null) throw redirect({ to: "/sign-in" })
    return next({ context: { userId: session.user.id } })
  })
