// Prints `scope=none|client|full` for the verify workflow's `changes` job (src/lib/dev/ci-scope.ts holds the rules).
// A PR is judged by its changed files; a push to main or a manual run is always full. The log says which and why.
import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"

import { changeScope } from "../src/lib/dev/ci-scope.ts"

const { EVENT_NAME, BASE, GITHUB_OUTPUT } = process.env

let scope = "full"
if (EVENT_NAME === "pull_request") {
  const changed = execFileSync(
    "git",
    [
      "diff",
      "--name-only",
      "--no-renames",
      "--diff-filter=ACDMRT",
      `${BASE}...HEAD`,
    ],
    { encoding: "utf8" }
  )
    .split("\n")
    .filter(Boolean)
  scope = changeScope(changed)
  console.log(`Changed files (${changed.length}):\n${changed.join("\n")}`)
  console.log(`Scope: ${scope}`)
} else {
  console.log(`Scope: full (a ${EVENT_NAME} always runs everything)`)
}
if (GITHUB_OUTPUT !== undefined)
  appendFileSync(GITHUB_OUTPUT, `scope=${scope}\n`)
