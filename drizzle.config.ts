// drizzle-kit: `pnpm db:generate` writes a migration into migrations/ from the exported tables below.
// Better Auth's own tables (migrations/0001_auth.sql) aren't exported, so they stay its own.
import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "sqlite",
  schema: [
    "./src/lib/chat/store.ts",
    "./src/lib/chat/message-index.ts",
    "./src/lib/chat/usage.ts",
    "./src/lib/chat/library.ts",
    "./src/lib/budget/transactions.ts",
  ],
  out: "./migrations",
  migrations: { prefix: "timestamp" },
})
