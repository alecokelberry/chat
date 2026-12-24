// Adds the owner's first passkey: open /setup#<SETUP_CODE>. The passkey request that follows carries the
// code in a cookie, so replace it once used (README, "Deploying").
import { useState } from "react"
import { createFileRoute } from "@tanstack/react-router"

import { AuthError, AuthPage, PasskeyButton } from "@/components/auth-page"
import { authClient } from "@/lib/auth/client"
import { clearSetupCookie, setupCookie } from "@/lib/auth/setup-code"
import { pageTitle } from "@/lib/utils"

export const Route = createFileRoute("/setup")({
  head: () => ({ meta: [{ title: pageTitle("Set up") }] }),
  component: Setup,
})

function Setup() {
  const [error, setError] = useState<string | null>(null)

  async function addPasskey() {
    setError(null)
    // A cookie for the one request that checks the code, so the code never rides in a URL.
    document.cookie = setupCookie(window.location.hash.slice(1))
    const { error } = await authClient.passkey
      .addPasskey({ createSession: true })
      .finally(() => {
        document.cookie = clearSetupCookie()
      })
    if (error === null) window.location.assign("/")
    else setError(error.message ?? "No passkey was added.")
  }

  return (
    <AuthPage>
      <PasskeyButton label="Add a passkey" onClick={addPasskey} />
      <AuthError message={error} />
    </AuthPage>
  )
}
