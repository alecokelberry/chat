// What the code plugin knows without Shiki's engine: which languages exist, how a fence's name resolves, and the finished-block
// cache. The page and the highlighting worker both read it, so the engine itself (code-plugin.ts) loads only where it runs.
import { bundledLanguagesInfo } from "shiki"
import type { BundledTheme } from "shiki"
import type { CodeHighlighterPlugin } from "streamdown"

// What the plugin hands Streamdown: tokens and colors, no grammar state.
export type WorkerResult = NonNullable<
  ReturnType<CodeHighlighterPlugin["highlight"]>
>

export type Themes = [BundledTheme, BundledTheme]

// Stryker disable all: Vite reads this glob as text, so a changed string fails the parse.
export const grammars = import.meta.glob<{ default: never }>(
  "/node_modules/@shikijs/langs-precompiled/dist/*.mjs"
)
// Stryker restore all
export const grammarFile = (id: string) =>
  `/node_modules/@shikijs/langs-precompiled/dist/${id}.mjs`

const ALIASES: Record<string, string> = Object.fromEntries(
  bundledLanguagesInfo.flatMap(({ id, aliases = [] }) =>
    aliases.map((alias) => [alias, id])
  )
)
export const resolve = (name: string) => {
  const key = name.trim().toLowerCase()
  return ALIASES[key] ?? key
}
export const supported = (id: string) => grammarFile(id) in grammars

// Finished blocks' results, least recently used out first.
const MAX_COST = 300_000
const MAX_ENTRIES = 5000
const cache = new Map<string, { cost: number; result: WorkerResult }>()
let cacheCost = 0

const costOf = (code: string, result: WorkerResult) =>
  result.tokens.length +
  Math.ceil(code.length / 64) +
  result.tokens.reduce((sum, line) => sum + line.length, 0)

export function cached(key: string) {
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
  }
  return hit?.result
}

export function remember(key: string, code: string, result: WorkerResult) {
  const old = cache.get(key)
  if (old) cacheCost -= old.cost
  cache.delete(key)
  const cost = costOf(code, result)
  cache.set(key, { cost, result })
  cacheCost += cost
  while ((cacheCost > MAX_COST || cache.size > MAX_ENTRIES) && cache.size > 1) {
    for (const [oldest, entry] of cache) {
      cacheCost -= entry.cost
      cache.delete(oldest)
      break
    }
  }
}

export const supportedLanguages = () =>
  bundledLanguagesInfo.map(({ id }) => id).filter(supported)
