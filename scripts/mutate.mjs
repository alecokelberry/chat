// Runs Stryker (mutation testing, stryker.config.json) on the src/lib logic that a unit test imports.
// `pnpm mutate` does every such file; `pnpm mutate --since <git ref>` only the ones the diff since that
// ref touches (the file itself, or a unit test that imports it); `pnpm mutate <file>…` named files.
// A file no unit test imports has nothing for Stryker to run, so it would only score 0 (e2e covers it).
import { execFileSync, spawnSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs"
import { dirname, join, normalize } from "node:path"

const tests = readdirSync("src", { recursive: true })
  .map((file) => join("src", String(file)))
  .filter((file) => /\.test\.tsx?$/.test(file))
/** @type {Map<string, string[]>} */
const importedBy = new Map()
for (const test of tests) {
  // A type-only import never runs, so it doesn't make a test cover that file.
  const source = readFileSync(test, "utf8").replace(
    /import type [^;]*?from\s*["'][^"']+["']/gs,
    ""
  )
  for (const [, id] of source.matchAll(
    /from\s*["']((?:@\/|\.\.?\/)[^"']+)["']/g
  )) {
    const from = id ?? ""
    const base =
      from.startsWith("@/") === true
        ? `src/${from.slice(2)}`
        : normalize(join(dirname(test), from))
    const file = [`${base}.ts`, `${base}/index.ts`].find(
      (path) => existsSync(path) === true
    )
    if (file === undefined || file.startsWith("src/lib/") !== true) continue
    importedBy.set(file, [...(importedBy.get(file) ?? []), test])
  }
}
const logic = [...importedBy.keys()].filter(
  (file) => !file.endsWith("/test-d1.ts")
)

const args = process.argv.slice(2)
/** @type {string[]} */
let files = logic
let config = "stryker.config.json"
if (args[0] === "--since") {
  /** @type {string[]} */
  const changed = execFileSync(
    "git",
    [
      "diff",
      "--name-only",
      "--diff-filter=d",
      `${args[1]}...HEAD`,
      "--",
      "src",
    ],
    { encoding: "utf8" }
  )
    .split("\n")
    .filter((line) => line !== "")
  // A PR reports its files' scores but doesn't fail on them: a file's old score would decide
  // whether any PR that touches it merges. Only the full run holds the break score.
  const pr = JSON.parse(readFileSync(config, "utf8"))
  pr.thresholds.break = null
  mkdirSync("reports", { recursive: true })
  config = "reports/stryker.pr.config.json"
  writeFileSync(config, JSON.stringify(pr))
  files = logic.filter(
    (file) =>
      changed.includes(file) ||
      (importedBy.get(file) ?? []).some((test) => changed.includes(test))
  )
} else if (args.length > 0) {
  files = args
}

if (files.length === 0) {
  console.log(
    "No src/lib logic with a unit test changed, so nothing to mutate."
  )
  process.exit(0)
}
console.log(`Mutating ${files.length} file(s):\n  ${files.join("\n  ")}`)
const { status } = spawnSync(
  "pnpm",
  ["exec", "stryker", "run", config, "--mutate", files.join(",")],
  { stdio: "inherit" }
)
process.exit(status ?? 1)
