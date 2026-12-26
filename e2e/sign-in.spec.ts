import { generateKeyPairSync, randomBytes } from "node:crypto"

import { BASE_URL } from "../playwright.config"

import {
  addAuthenticator,
  expect,
  expectSignedInAs,
  hydrated,
  settled,
  sidebar,
  signInAsDev,
  signInAsOwner,
  test,
} from "./session"

// Signing in (src/lib/auth): only a signed-in browser reaches Chat, the
// first passkey needs the setup code, and the passkey then signs in. A
// passkey this server doesn't know isn't offered.
// Chromium's virtual authenticator stands in for Touch ID.

test("signed out, Chat sends you to sign in", async ({ page }) => {
  await page.goto("/")
  await expect(page).toHaveURL(/\/sign-in$/)
  await expect(
    page.getByRole("button", { name: "Sign in with passkey" })
  ).toBeVisible()
  await expect(page).toHaveTitle("Sign in – Chat")
})

test.describe(() => {
  // The server refuses the code, and the browser logs the 401.
  test.use({ allowedProblems: [/status of 401/] })

  test("a wrong setup code adds no passkey", async ({ page }) => {
    await addAuthenticator(page)
    await page.goto("/setup#not-it")
    // A click before hydration is lost, and no alert follows.
    await hydrated(page)
    await page.getByRole("button", { name: "Add a passkey" }).click()
    await expect(page.getByRole("alert")).toHaveText(
      "That setup code isn't right."
    )
    await page.goto("/")
    await expect(page).toHaveURL(/\/sign-in$/)
  })
})

test("the owner adds a passkey with the setup code and signs in with it", async ({
  page,
  context,
}) => {
  await signInAsOwner(page)

  // Signed out (cookies gone), the same passkey signs back in.
  await context.clearCookies()
  await page.goto("/")
  await expect(page).toHaveURL(/\/sign-in$/)
  await hydrated(page)
  await page.getByRole("button", { name: "Sign in with passkey" }).click()
  await expectSignedInAs(page, "Alec Okelberry")
})

test("Dev signs in on this machine without a passkey", async ({ page }) => {
  await page.goto("/sign-in")
  // A tap before React hydrates the button is lost.
  await hydrated(page)
  await page.getByRole("button", { name: "Sign in as Dev" }).click()
  await expectSignedInAs(page, "Dev")
})

test("a worker's own Dev signs in only on this machine, by number", async ({
  playwright,
}) => {
  // The same server by another name is refused, as every address but
  // localhost is (live and Previews among them). The name goes in the Host
  // header: the dev server listens on localhost alone, which can be ::1.
  const here = await playwright.request.newContext({ baseURL: BASE_URL })
  const elsewhere = BASE_URL.replace("localhost", "127.0.0.1")
  const there = await here.post("/api/auth/dev-sign-in", {
    data: { as: "1" },
    headers: { host: new URL(elsewhere).host, origin: elsewhere },
  })
  expect(there.ok()).toBe(false)
  // Here, the same request signs in: the address is what was refused.
  const mine = await here.post("/api/auth/dev-sign-in", {
    data: { as: "1" },
    headers: { origin: BASE_URL },
  })
  expect(mine.ok(), await mine.text()).toBe(true)

  // A name that isn't a number never reaches an account.
  const named = await here.post("/api/auth/dev-sign-in", {
    data: { as: "owner@chat.test" },
    headers: { origin: BASE_URL },
  })
  expect(named.status()).toBe(400)
  await here.dispose()
})

test("a passkey this server doesn't know isn't offered", async ({
  page,
  context,
}) => {
  // A passkey for this site that no account here has: left over from an
  // older database, or one re-added since. It sits on the device next to
  // the owner's real one.
  const { cdp, authenticatorId } = await signInAsOwner(page)
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" })
  await cdp.send("WebAuthn.addCredential", {
    authenticatorId,
    credential: {
      credentialId: randomBytes(16).toString("base64"),
      isResidentCredential: true,
      rpId: "localhost",
      privateKey: privateKey
        .export({ format: "der", type: "pkcs8" })
        .toString("base64"),
      userHandle: randomBytes(16).toString("base64"),
      signCount: 0,
    },
  })

  // Signed out, sign-in asks only for passkeys the server knows, so the
  // device uses the real one without asking which.
  await context.clearCookies()
  await page.goto("/sign-in")
  await hydrated(page)
  await page.getByRole("button", { name: "Sign in with passkey" }).click()
  await expectSignedInAs(page, "Alec Okelberry")
})

// A session that ends while the app is open (signed out in another tab, or expired): the next page that
// loads data goes to sign-in, not to an error screen or an empty page.
test.describe(() => {
  // The list's failed request is logged on its way to sign-in, and the page leaves while a chat's WebSocket is open.
  test.use({
    allowedProblems: [
      /Couldn't load the files|WebSocket connection to .* failed/,
    ],
  })

  test("Files opened after the session ended goes to sign in", async ({
    page,
    context,
  }) => {
    await signInAsDev(page)
    await hydrated(page)
    const files = page
      .getByRole("button", { name: "Files", exact: true })
      .and(page.locator(":visible"))
    await expect(files).toBeVisible()
    await settled(page)
    await context.clearCookies()
    await files.click()
    await expect(page).toHaveURL(/\/sign-in$/)
  })
})

test("an old Library link opened after the session ended goes to sign in", async ({
  page,
  context,
}) => {
  await signInAsDev(page)
  await context.clearCookies()
  await page.goto("/library")
  await expect(page).toHaveURL(/\/sign-in$/)
})

// The page leaves while a chat's WebSocket is open, which the browser logs.
test.describe(() => {
  test.use({ allowedProblems: [/WebSocket connection to .* failed/] })

  test("Search used after the session ended goes to sign in", async ({
    page,
    context,
  }) => {
    await signInAsDev(page)
    await context.clearCookies()
    await page.keyboard.press("ControlOrMeta+k")
    await expect(page).toHaveURL(/\/sign-in$/)
  })

  test("Settings' Usage opened after the session ended goes to sign in", async ({
    page,
    context,
  }) => {
    await signInAsDev(page)
    await context.clearCookies()
    await sidebar(page)
      .getByRole("button", { name: "Dev", exact: true })
      .click()
    await expect(page).toHaveURL(/\/sign-in$/)
  })
})

// Each passkey step counts its own requests, so a mistyped key in the limits fails here.
for (const [path, max] of [
  ["generate-register-options", 5],
  ["verify-registration", 10],
  ["generate-authenticate-options", 10],
  ["verify-authentication", 10],
] as const) {
  test(`${path} is limited per address`, async ({ playwright }) => {
    // A fresh address each run, so neither the other tests' counts nor a repeated run's are touched.
    const octet = () => Math.floor(Math.random() * 254) + 1
    const api = await playwright.request.newContext({
      baseURL: BASE_URL,
      extraHTTPHeaders: { "cf-connecting-ip": `10.99.${octet()}.${octet()}` },
    })
    const statuses: number[] = []
    for (let attempt = 0; attempt < max + 2; attempt++) {
      const request = path.startsWith("generate")
        ? api.get(`/api/auth/passkey/${path}`)
        : api.post(`/api/auth/passkey/${path}`, {
            data: {},
            headers: { origin: BASE_URL },
          })
      statuses.push((await request).status())
    }
    expect(statuses.slice(0, max)).not.toContain(429)
    expect(statuses.slice(max)).toEqual([429, 429])
    await api.dispose()
  })
}

// The page's own chat socket is closed too when its session ends, and its reconnects are refused, which
// the browser logs; how many depends on timing.
test.describe(() => {
  test.use({ allowedProblems: [/WebSocket connection to .* failed/] })

  test("a chat socket left open after sign-out is closed on its next message", async ({
    page,
  }) => {
    await signInAsDev(page)
    await page.evaluate(
      (chat) =>
        new Promise<void>((resolve, reject) => {
          const socket = new WebSocket(
            `${location.origin.replace("http", "ws")}/api/chats/${chat}`
          )
          Object.assign(window, { chatSocket: socket })
          socket.onopen = () => resolve()
          socket.onerror = () => reject(new Error("socket failed"))
        }),
      crypto.randomUUID()
    )
    const signedOut = await page.request.post("/api/auth/sign-out", {
      data: {},
      headers: { origin: BASE_URL },
    })
    expect(signedOut.ok()).toBe(true)
    const code = page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const socket: unknown = Reflect.get(window, "chatSocket")
          if (!(socket instanceof WebSocket)) {
            reject(new Error("no socket was opened"))
            return
          }
          socket.onclose = (event) => resolve(event.code)
          socket.send("hello")
        })
    )
    expect(await code).toBe(4401)
  })
})

// The page's own chat socket is closed too, and its reconnects are refused, which the browser logs.
test.describe(() => {
  test.use({ allowedProblems: [/WebSocket connection to .* failed/] })

  test("a silent chat socket is closed after sign-out too", async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await signInAsDev(page)
    await page.evaluate(
      (chat) =>
        new Promise<void>((resolve, reject) => {
          const socket = new WebSocket(
            `${location.origin.replace("http", "ws")}/api/chats/${chat}`
          )
          Object.assign(window, {
            chatClosed: new Promise<number>((done) => {
              socket.onclose = (event) => done(event.code)
            }),
          })
          socket.onopen = () => resolve()
          socket.onerror = () => reject(new Error("socket failed"))
        }),
      crypto.randomUUID()
    )
    const signedOut = await page.request.post("/api/auth/sign-out", {
      data: {},
      headers: { origin: BASE_URL },
    })
    expect(signedOut.ok()).toBe(true)
    // Nothing is sent: the chat's own check, every few seconds on a local run, closes it.
    const code = await page.evaluate(() => Reflect.get(window, "chatClosed"))
    expect(code).toBe(4401)
  })
})
