// How much of CI a PR needs, from the paths it changes (verify.yml's `changes` job, via scripts/ci-scope.mjs).
// `none`: only docs, so just `check` runs. `client`: only browser-side code and e2e specs (reported now; a later ticket runs only the affected tests). Anything else, or nothing listed, is `full`.
export type Scope = "none" | "client" | "full"

// Folders where a .md file is code or a fixture, not docs.
const CODE_FOLDERS = [
  "src/",
  "e2e/",
  "migrations/",
  "scripts/",
  "patches/",
  "lint/",
  "public/",
  ".github/",
]
const E2E = "e2e/"
const DOC_FILES = new Set(["LICENSE", "skills-lock.json"])
const CLIENT_FOLDERS = [
  "src/components/",
  "src/styles/",
  "public/",
  "e2e/screenshots.spec.ts-snapshots/",
]

const startsWithAny = (path: string, folders: readonly string[]) =>
  folders.some((folder) => path.startsWith(folder))

function isDoc(path: string): boolean {
  if (
    DOC_FILES.has(path) ||
    path.startsWith("docs/") ||
    path.startsWith(".claude/")
  ) {
    return true
  }
  return path.endsWith(".md") && !startsWithAny(path, CODE_FOLDERS)
}

function isClient(path: string): boolean {
  if (startsWithAny(path, CLIENT_FOLDERS)) return true
  return (
    path.startsWith(E2E) &&
    path.endsWith(".spec.ts") &&
    !path.slice(E2E.length).includes("/")
  )
}

export function changeScope(paths: readonly string[]): Scope {
  if (paths.length === 0) return "full"
  if (paths.every(isDoc)) return "none"
  if (paths.every((path) => isDoc(path) || isClient(path))) return "client"
  return "full"
}
