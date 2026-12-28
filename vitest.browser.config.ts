import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

// Component tests: Vitest Browser Mode renders one component in headless Chromium with the app's real CSS (`*.browser.test.tsx`, beside the component).
// Only Tailwind and React load, never the Worker or router plugins. CHROMIUM_PATH points at an installed Chromium where Playwright's own isn't downloaded.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), viteReact()],
  test: {
    name: "browser",
    include: ["src/**/*.browser.test.tsx"],
    setupFiles: ["./vitest.browser-setup.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        launchOptions: { executablePath: process.env.CHROMIUM_PATH },
      }),
      instances: [{ browser: "chromium" }],
    },
  },
})
