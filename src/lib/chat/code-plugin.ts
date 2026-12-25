// The code plugin for streamdown (reply.tsx): Shiki's raw JavaScript engine
// on precompiled grammars, so no regex is translated in the browser. One
// highlighter loads each language on first use; a streaming block
// re-tokenizes only its newest lines, and finished blocks are cached.
import {
  createHighlighterCore,
  type HighlighterCore,
  type TokensResult,
} from "shiki/core"
import { createJavaScriptRawEngine } from "shiki/engine/javascript"
import { bundledThemes } from "shiki/themes"
import type { CodeHighlighterPlugin } from "streamdown"

import {
  cached,
  grammarFile,
  grammars,
  remember,
  resolve,
  supported,
  supportedLanguages,
  type Themes,
} from "@/lib/chat/code-languages"

type HighlightResult = TokensResult

// One highlighter, built with the plugin's themes the first time it's needed.
// A failed load (a chunk fetch on a bad connection) is forgotten, so the next
// block tries again.
let highlighter: Promise<HighlighterCore> | undefined
const loaded = new Map<string, Promise<void>>()

// The names come in a message in the worker, so only a bundled theme's own name is called.
function loadTheme(name: Themes[number]) {
  const load = Object.hasOwn(bundledThemes, name)
    ? bundledThemes[name]
    : undefined
  if (load === undefined) throw new Error(`Unknown theme: ${name}`)
  return load()
}

function getHighlighter(themes: Themes) {
  highlighter ??= createHighlighterCore({
    themes: themes.map(loadTheme),
    langs: [],
    engine: createJavaScriptRawEngine(),
  })
  highlighter.catch(() => (highlighter = undefined))
  return highlighter
}

async function ready(id: string, themes: Themes) {
  const shiki = await getHighlighter(themes)
  if (id === "text") return shiki
  let pending = loaded.get(id)
  const load = grammars[grammarFile(id)]
  if (pending === undefined && load !== undefined) {
    pending = load().then((m) => shiki.loadLanguage(m.default))
    pending.catch(() => loaded.delete(id))
    loaded.set(id, pending)
  }
  await pending
  return shiki
}

// A streaming block's complete lines, tokenized, per language: the next
// update continues from their grammar state instead of starting over.
type Partial = {
  prefix: string
  rows: HighlightResult["tokens"]
  state: HighlightResult["grammarState"]
}
const partials = new Map<string, Partial[]>()

function shift(rows: HighlightResult["tokens"], by: number) {
  if (by !== 0)
    for (const row of rows) for (const token of row) token.offset += by
}

function tokenize(
  shiki: HighlighterCore,
  code: string,
  key: string,
  lang: string,
  themes: Themes
): HighlightResult {
  const options = { light: themes[0], dark: themes[1] }
  const list = partials.get(key) ?? []
  const at = list.findIndex((p) => code.startsWith(p.prefix))
  const base = at === -1 ? undefined : list.splice(at, 1)[0]
  let prefix = base?.prefix ?? ""
  let rows = base?.rows ?? []
  let state = base?.state
  const cut = code.lastIndexOf("\n") + 1
  if (cut > prefix.length) {
    const head = shiki.codeToTokens(code.slice(prefix.length, cut), {
      lang,
      themes: options,
      grammarState: state,
    })
    head.tokens.pop()
    shift(head.tokens, prefix.length)
    rows = rows.concat(head.tokens)
    state = head.grammarState
    prefix = code.slice(0, cut)
    list.unshift({ prefix, rows, state })
  } else if (base) list.unshift(base)
  list.length = Math.min(list.length, 4)
  partials.set(key, list)
  const tail = shiki.codeToTokens(code.slice(cut), {
    lang,
    themes: options,
    grammarState: state,
  })
  shift(tail.tokens, cut)
  return { ...tail, tokens: rows.concat(tail.tokens) }
}

export function createCodePlugin(options: {
  themes: Themes
}): CodeHighlighterPlugin {
  const { themes } = options
  return {
    name: "shiki",
    type: "code-highlighter",
    supportsLanguage: (language) => supported(resolve(language)),
    getSupportedLanguages: supportedLanguages,
    getThemes: () => themes,
    highlight({ code, language, isIncomplete = false }, callback) {
      const resolved = resolve(language)
      const id = supported(resolved) ? resolved : "text"
      const key = `${id}:${themes[0]}:${themes[1]}\n${code}`
      const hit = cached(key)
      if (hit) return hit
      void ready(id, themes)
        .then((shiki) => {
          const lang = shiki.getLoadedLanguages().includes(id) ? id : "text"
          const result =
            cached(key) ?? tokenize(shiki, code, `${id}:${lang}`, lang, themes)
          if (!isIncomplete) remember(key, code, result)
          callback?.(result)
        })
        .catch((error: unknown) => {
          console.error("[code] Failed to highlight code:", error)
        })
      return null
    },
  }
}
