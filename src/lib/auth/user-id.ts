// The signed-in user's id for a server function, or null when nobody is signed in.
import { getRequest } from "@tanstack/react-start/server"

import { getAuth } from "@/lib/auth/server"

export async function userId(): Promise<string | null> {
  const session = await getAuth().api.getSession({
    headers: getRequest().headers,
  })
  return session?.user.id ?? null
}
