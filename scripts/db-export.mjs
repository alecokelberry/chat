// Backs up the D1 database (`pnpm db:export`, or `--local`) as data-only .sql in backups/ (ignored).
// `wrangler d1 export` refuses a database with a virtual table (Search's FTS5), so this exports each real table by name; a restore makes the schema with migrations.
import { execFileSync } from "node:child_process"
import { mkdirSync } from "node:fs"

const DATABASE = "chat"
const where = process.argv.includes("--local") === true ? "--local" : "--remote"

// The export's output is dropped: on a remote export it holds a one-hour download link to the whole database.
const wrangler = (args, stdio = "pipe") =>
  execFileSync("pnpm", ["exec", "wrangler", ...args], {
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
    stdio,
  })

const [{ results: tables }] = JSON.parse(
  wrangler([
    "d1",
    "execute",
    DATABASE,
    where,
    "--json",
    "--command",
    "SELECT name, sql FROM sqlite_master WHERE type = 'table'",
  ])
)

const names = tables.map(({ name }) => String(name))
const virtual = tables
  .filter(
    ({ sql }) => typeof sql === "string" && /^CREATE VIRTUAL TABLE/i.test(sql)
  )
  .map(({ name }) => String(name))
const skipped = new Set(
  names.filter(
    (name) =>
      /^(sqlite_|_cf_)/.test(name) ||
      name === "d1_migrations" ||
      virtual.some((table) => name === table || name.startsWith(`${table}_`))
  )
)
const real = names.filter((name) => !skipped.has(name))

mkdirSync("backups", { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, "-")
const output = `backups/${DATABASE}-${where.slice(2)}-${stamp}.sql`
wrangler(
  [
    "d1",
    "export",
    DATABASE,
    where,
    "--no-schema",
    ...real.flatMap((name) => ["--table", name]),
    "--output",
    output,
    ...(where === "--remote" ? ["--skip-confirmation"] : []),
  ],
  ["ignore", "ignore", "inherit"]
)
console.log(`Backed up ${real.length} tables to ${output}`)
