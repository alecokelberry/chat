// Server functions for sign-in state, so pages ask the server on first load and on client navigation.
import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"

import { toCustomize } from "@/lib/ai/style"
import { devSignInAllowed, getAuth } from "@/lib/auth/server"

export function accountOf(user: {
  name: string
  email: string
  responseStyle: string
  customInstructions: string
}) {
  const { name, email, responseStyle, customInstructions } = user
  return {
    name,
    email,
    customize: toCustomize({
      style: responseStyle,
      custom: customInstructions,
    }),
  }
}

export const getSession = createServerFn({ method: "GET" }).handler(
  async () => {
    const session = await getAuth().api.getSession({
      headers: getRequest().headers,
    })
    return session === null ? null : accountOf(session.user)
  }
)

export const getCustomizeNow = createServerFn({ method: "GET" }).handler(
  async () => {
    const session = await getAuth().api.getSession({
      headers: getRequest().headers,
      query: { disableCookieCache: true },
    })
    if (session === null) return null
    const { responseStyle, customInstructions } = session.user
    return toCustomize({ style: responseStyle, custom: customInstructions })
  }
)

export const getSignIn = createServerFn({ method: "GET" }).handler(() => ({
  dev: devSignInAllowed(getRequest().url),
}))
