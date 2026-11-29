// Signs out of this device, then lands on /sign-in. A failure throws, so the caller's button shows it.
// The auth client loads when it runs, not with every page.
import { useNavigate } from "@tanstack/react-router"

export const SIGN_OUT_CONFIRM = "Signs you out on this device"

export function useSignOut() {
  const navigate = useNavigate()
  return async function signOut() {
    const { authClient } = await import("@/lib/auth/client")
    const { error } = await authClient.signOut()
    if (error) throw new Error(error.message ?? "Couldn't sign out")
    await navigate({ to: "/sign-in" })
  }
}
