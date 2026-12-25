import babel from "@rolldown/plugin-babel"
import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react"
import { defaultClientConditions, defineConfig } from "vite"

// The e2e build (`--mode test`) resolves browser packages with the "development" condition so ui-sdk's misuse warnings stay on (e2e/session.ts fails on them).
// Only the browser bundle changes.
// The Worker is minified (Vite doesn't by default) but keeps names: the agents package routes sub-agents and workflows by `constructor.name`.
export default defineConfig(({ mode }) => ({
  resolve: { tsconfigPaths: true },
  // The highlighter's worker splits each grammar into its own chunk, which needs ES modules (the default, iife, can't).
  worker: { format: "es" },
  environments: {
    ssr: {
      build: {
        minify: true,
        rolldownOptions: { output: { keepNames: true } },
      },
    },
    ...(mode === "test"
      ? {
          client: {
            resolve: {
              conditions: [
                ...defaultClientConditions.filter(
                  (condition) => condition !== "development|production"
                ),
                "development",
              ],
            },
          },
        }
      : {}),
  },
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    tanstackStart(),
    // React Compiler 1.0 on the browser and Worker builds, through Babel ahead of the React plugin (its own `compiler: true` is the experimental Oxc port).
    babel({ presets: [reactCompilerPreset()] }),
    viteReact(),
  ],
}))
