// The Worker's entry: chat requests go to their agent, a missing file gets a bare 404, everything else to TanStack Start.
// The free plan gives a request 10 ms of CPU, so once-per-isolate work is done here at startup, which has its own 1 s.
// The agent's Durable Object class is exported here so Workers can find it (wrangler.jsonc).
import handler from "@tanstack/react-start/server-entry"

import { getAuth } from "./lib/auth/server"
import { routeChatRequest } from "./lib/chat/route"
import { cn } from "./lib/utils"
import { getRouter } from "./router"

export { ChatAgent } from "./lib/chat/agent"

const router = getRouter()
// loadRouteChunk may return undefined, hence the async wrapper.
await Promise.all(
  Object.values(router.routesById).map(async (route) => {
    await router.loadRouteChunk(route)
  })
)
getAuth()
cn("p-1", "p-2")

/** Workers serves files that exist before the Worker runs, so a path reaching here is a 404; no route may end in a dot and letters. */
const FILE_PATH = /\.[a-z0-9]+$/i

export default {
  async fetch(request) {
    if (FILE_PATH.test(new URL(request.url).pathname)) {
      return new Response(null, { status: 404 })
    }
    return (await routeChatRequest(request)) ?? handler.fetch(request)
  },
} satisfies ExportedHandler<Env>
