import { fc, it } from "@fast-check/vitest"
import { expect, test } from "vitest"

import { changeScope, type Scope } from "@/lib/dev/ci-scope"

test("a docs-only change needs no tests", () => {
  expect(
    changeScope([
      "docs/decisions.md",
      "README.md",
      "AGENTS.md",
      "GLOSSARY.md",
      "LICENSE",
      "skills-lock.json",
      ".claude/skills/grilling/SKILL.md",
    ])
  ).toBe("none")
})

test("browser code and e2e specs are client", () => {
  expect(changeScope(["src/components/chat/composer.tsx"])).toBe("client")
  expect(changeScope(["src/styles/typeset.css", "docs/decisions.md"])).toBe(
    "client"
  )
  expect(changeScope(["e2e/search.spec.ts"])).toBe("client")
  expect(changeScope(["e2e/screenshots.spec.ts-snapshots/a.png"])).toBe(
    "client"
  )
})

test("anything that runs on the server, builds or configures CI is full", () => {
  for (const path of [
    "src/lib/chat/store.ts",
    "src/routes/api/chat.ts",
    "src/server.ts",
    "package.json",
    "pnpm-lock.yaml",
    "migrations/0001_init.sql",
    ".github/workflows/verify.yml",
    "e2e/session.ts",
    "e2e/seed.sql",
    "e2e/fixtures/note.md",
    "src/lib/dev/notes.md",
    "playwright.config.ts",
  ]) {
    expect(changeScope([path])).toBe("full")
  }
})

test("no changed files is full, not none", () => {
  expect(changeScope([])).toBe("full")
})

const RANK: Record<Scope, number> = { none: 0, client: 1, full: 2 }
const known = [
  "docs/a.md",
  "README.md",
  "src/components/x.tsx",
  "e2e/a.spec.ts",
  "src/lib/x.ts",
  "package.json",
]
const knownPath = fc.constantFrom(...known)
const anyPath = fc.oneof(knownPath, fc.string({ minLength: 1 }), fc.webPath())

it.prop([
  fc.array(anyPath, { minLength: 1 }),
  fc.array(anyPath, { minLength: 1 }),
])("a change is as big as its biggest file", (a, b) => {
  const biggest = Math.max(RANK[changeScope(a)], RANK[changeScope(b)])
  expect(RANK[changeScope([...a, ...b])]).toBe(biggest)
})

// Paths from every folder where a set could leak, minus the ones that really are docs or client.
const folder = fc.constantFrom(
  "",
  "src/",
  "src/lib/",
  "src/routes/",
  "src/components/chat/",
  "e2e/",
  "e2e/fixtures/",
  "docs/",
  ".github/workflows/",
  ".claude/",
  "migrations/",
  "scripts/",
  "public/",
  "patches/"
)
const extension = fc.constantFrom(
  ".ts",
  ".tsx",
  ".md",
  ".json",
  ".yml",
  ".sql",
  ".png"
)
const stray = fc
  .tuple(folder, fc.stringMatching(/^[a-z]{1,8}$/), extension)
  .map(([dir, name, ext]) => `${dir}${name}${ext}`)
  .filter((path) => changeScope([path]) === "full")

it.prop([fc.array(anyPath), stray])(
  "a path outside the known docs and client sets makes it full",
  (paths, one) => {
    expect(changeScope([...paths, one])).toBe("full")
  }
)

test("a .md in public/ is served, so it is client, not docs", () => {
  expect(changeScope(["public/x.md"])).toBe("client")
})

test("the places a set could leak into are full", () => {
  for (const path of [
    "src/lib/x.ts",
    "e2e/fixtures/x.md",
    ".github/x.md",
    "src/x.md",
  ]) {
    expect(changeScope([path])).toBe("full")
  }
})
