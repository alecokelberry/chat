// Better Auth on D1, passkeys only: no passwords, no open sign-up. A passkey is added signed in, or on
// /setup with SETUP_CODE, to the account OWNER_USER_ID names. With DEV_SIGN_IN set, /api/auth/dev-sign-in signs a local browser in as Dev.
import { env } from "cloudflare:workers"
import { betterAuth, type BetterAuthPlugin } from "better-auth"
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"
import { tanstackStartCookies } from "better-auth/tanstack-start"
import { passkey } from "@better-auth/passkey"
import { z } from "zod"

import { ownerAccount } from "@/lib/auth/owner"
import { readSetupCode } from "@/lib/auth/setup-code"
import {
  customWordsSchema,
  responseStyleSchema,
} from "@/lib/auth/customize-rules"

const LIVE_HOST = "chat.alecokelberry.workers.dev"
const PREVIEW_SUFFIX = "-chat.alecokelberry.workers.dev"

const DEV = { email: "dev@chat.test", name: "Dev" }

const devAccount = (as?: string) =>
  as === undefined ? DEV : { ...DEV, email: `dev+${as}@chat.test` }

export function devSignInAllowed(url: string): boolean {
  return env.DEV_SIGN_IN === "1" && new URL(url).hostname === "localhost"
}

async function sameCode(a: string, b: string): Promise<boolean> {
  const digest = async (text: string) =>
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
    ).toString()
  const [x, y] = await Promise.all([digest(a), digest(b)])
  return x === y
}

const devSignIn = {
  id: "dev-sign-in",
  endpoints: {
    devSignIn: createAuthEndpoint(
      "/dev-sign-in",
      {
        method: "POST",
        body: z.object({
          as: z
            .string()
            .regex(/^\d{1,3}$/)
            .optional(),
        }),
      },
      async (ctx) => {
        if (ctx.request === undefined || !devSignInAllowed(ctx.request.url)) {
          throw APIError.fromStatus("NOT_FOUND")
        }
        const account = devAccount(ctx.body.as)
        const adapter = ctx.context.internalAdapter
        const find = async () =>
          (await adapter.findUserByEmail(account.email))?.user ?? null
        const user =
          (await find()) ??
          (await adapter
            .createUser({ ...account, emailVerified: false }, { method: "dev" })
            .catch(async (error: unknown) => {
              const found = await find()
              if (found === null) throw error
              return found
            }))
        const session = await adapter.createSession(user.id)
        await setSessionCookie(ctx, { session, user })
        return ctx.json({ ok: true })
      }
    ),
  },
} satisfies BetterAuthPlugin

// Signed out, Better Auth asks the device for any passkey for the site; this narrows it to known credentials.
const knownPasskeysOnly = {
  id: "known-passkeys-only",
  hooks: {
    after: [
      {
        matcher: (ctx) => ctx.path === "/passkey/generate-authenticate-options",
        handler: createAuthMiddleware(async (ctx) => {
          if ((await getSessionFromCtx(ctx)) !== null) return
          const options = ctx.context.returned
          if (typeof options !== "object" || options === null) return
          const passkeys = await ctx.context.adapter.findMany<{
            credentialID: string
            transports?: string | null
          }>({ model: "passkey" })
          if (passkeys.length === 0) return
          Object.assign(options, {
            allowCredentials: passkeys.map((passkey) => ({
              id: passkey.credentialID,
              type: "public-key",
              transports: passkey.transports?.split(","),
            })),
          })
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin

function createAuth() {
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    // A Preview's own origin is trusted only on its own host, so a passkey can't be replayed across Previews.
    baseURL: { allowedHosts: [LIVE_HOST, `*${PREVIEW_SUFFIX}`, "localhost:*"] },
    trustedOrigins: (request) => {
      const url = request === undefined ? undefined : new URL(request.url)
      return url?.hostname.endsWith(PREVIEW_SUFFIX) === true ? [url.origin] : []
    },
    telemetry: { enabled: false },
    // validateSchema is off: Better Auth's per-isolate schema read from D1 costs CPU, and `pnpm run deploy` migrates first.
    // Cloudflare sets this header itself, so a caller can't choose the address a limit counts against.
    advanced: {
      database: { validateSchema: false },
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    // Limits are kept in D1 (the rateLimit table): an isolate's memory is not shared, so a count there is
    // close to no limit. The setup code and the passkey ceremonies get tighter ones.
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/passkey/generate-register-options": { window: 60, max: 5 },
        "/passkey/verify-registration": { window: 60, max: 10 },
        "/passkey/generate-authenticate-options": { window: 60, max: 10 },
        "/passkey/verify-authentication": { window: 60, max: 10 },
      },
    },
    // A signed 5-minute session cookie spares a D1 read per request.
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
    user: {
      additionalFields: {
        responseStyle: {
          type: "string",
          defaultValue: "default",
          validator: { input: responseStyleSchema },
        },
        customInstructions: {
          type: "string",
          defaultValue: "",
          validator: { input: customWordsSchema },
        },
      },
    },
    plugins: [
      passkey({
        rpName: "Chat",
        // One per database, so the phone offers one passkey (wrangler.jsonc).
        rpID: env.PASSKEY_RP_ID,
        registration: {
          requireSession: false,
          resolveUser: async ({ ctx }) => {
            // Live, /setup is turned off by replacing the code with a random one (README.md).
            const code: unknown = env.SETUP_CODE
            const given = readSetupCode(
              ctx.request?.headers.get("cookie") ?? null
            )
            if (
              typeof code !== "string" ||
              code === "" ||
              given === null ||
              !(await sameCode(given, code))
            ) {
              throw APIError.fromStatus("UNAUTHORIZED", {
                message: "That setup code isn't right.",
              })
            }
            const adapter = ctx.context.internalAdapter
            const user = await ownerAccount(env.OWNER_USER_ID, {
              findUserById: async (id) =>
                (await adapter.findUserById(id)) ?? null,
              createUser: (account) =>
                adapter.createUser(account, { method: "passkey-setup" }),
            })
            return { id: user.id, name: user.email, displayName: user.name }
          },
        },
      }),
      knownPasskeysOnly,
      ...(env.DEV_SIGN_IN === "1" ? [devSignIn] : []),
      tanstackStartCookies(),
    ],
  })
}

let auth: ReturnType<typeof createAuth> | undefined

export function getAuth() {
  auth ??= createAuth()
  return auth
}

/** The session these request headers carry, or null when nobody is signed in: the one place a session is
 *  read. `fresh` skips Better Auth's cookie cache, for a value that must show an edit made a moment ago. */
export function readSession(headers: Headers, { fresh = false } = {}) {
  return getAuth().api.getSession({
    headers,
    ...(fresh ? { query: { disableCookieCache: true } } : {}),
  })
}
