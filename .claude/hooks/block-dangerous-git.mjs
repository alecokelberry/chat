// PreToolUse (Bash): stops git commands that destroy work or rewrite shared
// history. Pushing a branch is allowed, because threads push their own
// `claude/*` branches; a push to main, a bare --force (--force-with-lease is
// fine) and a branch delete are not. Exit 2 tells Claude the command is blocked.
// `reset --hard` and `--no-verify` are denied in settings.json; main is also
// guarded by .githooks/pre-push.
import { readFileSync } from "node:fs"

let command
try {
  command = JSON.parse(readFileSync(0, "utf8")).tool_input?.command
} catch {
  process.exit(0)
}
if (typeof command !== "string") process.exit(0)

const blocked = [
  [/\bgit\s+clean\s+-\w*f/, "git clean -f deletes untracked files"],
  [/\bgit\s+branch\s+-D\b/, "git branch -D deletes a branch unmerged"],
  [
    /\bgit\s+(checkout|restore)\s+(--\s+)?\.(\s|$)/,
    "this discards every uncommitted change",
  ],
  [
    /\bgit\s+push\b[^|;&]*\s--force(?!-)/,
    "a bare --force overwrites the remote; use --force-with-lease on your own branch",
  ],
  [
    /\bgit\s+push\b[^|;&]*\s-\w*f\b/,
    "-f overwrites the remote; use --force-with-lease on your own branch",
  ],
  [
    /\bgit\s+push\b[^|;&]*\s(--delete|-d)\b/,
    "deleting a remote branch is Alec's to run",
  ],
  [/\bgit\s+push\b[^|;&]*\s:\S/, "deleting a remote branch is Alec's to run"],
  [
    /\bgit\s+push\b[^|;&]*(\s|:|\+|refs\/heads\/)(main|master)(\s|$)/,
    "main only changes through a merged PR",
  ],
]
for (const [pattern, why] of blocked) {
  if (pattern.test(command)) {
    process.stderr.write(
      `BLOCKED: ${command}\n${why}. Ask Alec to run it if it is really needed.\n`
    )
    process.exit(2)
  }
}
