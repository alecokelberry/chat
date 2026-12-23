// The signed-in guard for server functions: add `signedIn` to one and its handler gets `context.userId`;
// a signed-out call is refused here, before the handler runs, with a redirect to /sign-in: a page whose loader makes the call lands on sign-in
// (a session that ended while the app was open), and anything else sees a rejected call. Only getApp and getSession answer a signed-out
// visitor (with null), because the layout and /sign-in ask them before anyone is signed in.
import { redirect } from "@tanstack/react-router"
import { createMiddleware } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"

import { readSession } from "@/lib/auth/server"

export const signedIn = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const session = await readSession(getRequest().headers)
    if (session === null) throw redirect({ to: "/sign-in" })
    return next({ context: { userId: session.user.id } })
  }
)
