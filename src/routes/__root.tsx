// The document every page renders into: fonts, tokens, saved color scheme and accent, the installable head
// (manifest, apple-touch-icon, theme-color written server-side from the cookie for iOS's launch read).
import "@fontsource-variable/geist"
import "@fontsource-variable/geist-mono"
import "@/components/ui/dev-agent"

import type { ReactNode } from "react"
import {
  HeadContent,
  ScriptOnce,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router"

import { EARLY_TAPS_SCRIPT, ReplayEarlyTaps } from "@/components/ui/early-taps"
import { FocusModality } from "@/components/ui/focus-modality"
import { AppPreferences, THEME_COLOR_SCRIPT } from "@/components/ui/preferences"
import { PressFeedback } from "@/components/ui/press-feedback"
import { Toaster } from "@/components/ui/toast"
import { Viewport } from "@/components/ui/viewport"
import { ACCENT_SCRIPT, savedTheme, THEME_COLOR } from "@/lib/theme"

import appCss from "@/styles/app.css?url"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { name: "color-scheme", content: "light dark" },
      { title: "Chat" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  loader: () => ({ theme: savedTheme() }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: ReactNode }) {
  const { theme } = Route.useLoaderData()
  const color = (own: "light" | "dark") =>
    THEME_COLOR[theme === "system" ? own : theme]
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        {/* Here, not in head(): HeadContent keeps one meta per name. */}
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content={color("light")}
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content={color("dark")}
        />
        <ScriptOnce>{THEME_COLOR_SCRIPT}</ScriptOnce>
        <ScriptOnce>{ACCENT_SCRIPT}</ScriptOnce>
        <ScriptOnce>{EARLY_TAPS_SCRIPT}</ScriptOnce>
      </head>
      <body>
        <AppPreferences>{children}</AppPreferences>
        <ReplayEarlyTaps />
        <FocusModality />
        <PressFeedback />
        <Viewport />
        <Toaster />
        <Scripts />
      </body>
    </html>
  )
}
