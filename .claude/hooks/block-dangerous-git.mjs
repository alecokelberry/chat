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

// `git`, any options (-C dir, -c k=v), then the subcommand.
const git = (sub) => new RegExp(`\\bgit\\b[^|;&]*?\\s${sub}\\b([^|;&]*)`)
const push = command.match(git("push"))?.[1]
const clean = command.match(git("clean"))?.[1]

const blocked = [
  [
    clean &&
      !/\s(-\w*n\w*|--dry-run)(\s|$)/.test(clean + " ") &&
      /\s(-\w*f\w*|--force)(\s|$)/.test(clean),
    "git clean -f deletes untracked files",
  ],
  [
    /\bgit\b[^|;&]*?\sbranch\s+-D\b/.test(command),
    "git branch -D deletes a branch unmerged",
  ],
  [
    /\bgit\b[^|;&]*?\s(checkout|restore)\s+(--\s+)?\.(\s|$)/.test(command),
    "this discards every uncommitted change",
  ],
  [
    push &&
      /\s(--force(?!-with-lease|-if-includes)|-\w*f\w*)(\s|$)/.test(push + " "),
    "a bare --force overwrites the remote; use --force-with-lease on your own branch",
  ],
  [
    push && /\s\+\S/.test(push),
    "a +refspec forces the push; use --force-with-lease on your own branch",
  ],
  [
    push && /\s(--delete|-d)\b|\s:\S/.test(push),
    "deleting a remote branch is Alec's to run",
  ],
  [
    push && /(\s|:|\+|refs\/heads\/)(main|master)(\s|$)/.test(push + " "),
    "main only changes through a merged PR",
  ],
]
for (const [hit, why] of blocked) {
  if (hit) {
    process.stderr.write(
      `BLOCKED: ${command}\n${why}. Ask Alec to run it if it is really needed.\n`
    )
    process.exit(2)
  }
}
