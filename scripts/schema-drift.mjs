// Fails when the Drizzle schema and migrations/ disagree: it runs `drizzle-kit generate` on a copy of migrations/ (the real folder is never written)
// and fails if that writes a migration, which a column added without one would.
import { execFileSync } from "node:child_process"
import {
  cpSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"

const copy = ".wrangler/drift"
const config = "drizzle.drift.config.ts"
const files = (dir) => readdirSync(dir, { recursive: true }).toSorted()

rmSync(copy, { recursive: true, force: true })
cpSync("migrations", copy, { recursive: true })
const source = readFileSync("drizzle.config.ts", "utf8")
if (source.includes('out: "./migrations"') === false) {
  console.error('drizzle.config.ts no longer has `out: "./migrations"`.')
  process.exit(1)
}
writeFileSync(config, source.replace('out: "./migrations"', `out: "./${copy}"`))
try {
  execFileSync(
    "pnpm",
    ["exec", "drizzle-kit", "generate", "--config", config],
    {
      stdio: "pipe",
    }
  )
  const before = new Set(files("migrations"))
  const added = files(copy).filter((file) => !before.has(file))
  if (added.length > 0) {
    console.error(
      `The schema has changes no migration has: run \`pnpm db:generate\` (it would write ${added.join(", ")}).`
    )
    process.exitCode = 1
  } else console.log("Schema and migrations agree.")
} finally {
  rmSync(config, { force: true })
  rmSync(copy, { recursive: true, force: true })
}
