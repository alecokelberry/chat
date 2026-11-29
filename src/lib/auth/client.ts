// Better Auth's browser client with passkeys, talking to /api/auth (src/lib/auth/server.ts).
import { createAuthClient } from "better-auth/react"
import { inferAdditionalFields } from "better-auth/client/plugins"
import { passkeyClient } from "@better-auth/passkey/client"

export const authClient = createAuthClient({
  plugins: [
    passkeyClient(),
    inferAdditionalFields({
      user: {
        responseStyle: { type: "string" },
        customInstructions: { type: "string" },
      },
    }),
  ],
})
