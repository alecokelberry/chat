// The signed-in guard for server functions: add `signedIn` to one and its handler gets `context.userId`;
// a signed-out call is refused here, before the handler runs. Only getApp and getSession answer a signed-out
// visitor (with null), because the layout and /sign-in ask them before anyone is signed in.
import { createMiddleware } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"

import { readSession } from "@/lib/auth/server"

export const signedIn = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const session = await readSession(getRequest().headers)
    if (session === null) throw new Error("Not signed in")
    return next({ context: { userId: session.user.id } })
  }
)
