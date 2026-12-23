// What a reply's web searches and page reads show, read from its webSearch and readPage tool parts.
// A chat's messages are data, so each field is checked and only http(s) addresses are kept.
import { field } from "@/lib/field"

export type Source = { title: string; url: string; site: string }

export type Search = {
  kind: "search" | "read"
  query: string
  running: boolean
  found: boolean
  error: string | undefined
  results: Source[]
}

const text = (value: unknown) => (typeof value === "string" ? value : "")

const isWebLink = (url: string) => {
  try {
    const { protocol } = new URL(url)
    return protocol === "https:" || protocol === "http:"
  } catch {
    return false
  }
}

function resultsOf(kind: Search["kind"], output: unknown): Source[] {
  const results = kind === "read" ? [output] : field(output, "results")
  if (!Array.isArray(results)) return []
  return results.flatMap((result: unknown) => {
    const url = text(field(result, "url"))
    const site = text(field(result, "site"))
    if (!isWebLink(url) || site === "") return []
    return [{ title: text(field(result, "title")) || site, url, site }]
  })
}

const KINDS: Record<string, Search["kind"]> = {
  "tool-webSearch": "search",
  "tool-readPage": "read",
}

export function searchesOf(message: { parts: readonly unknown[] }): Search[] {
  return message.parts.flatMap((part) => {
    const kind = KINDS[text(field(part, "type"))]
    if (kind === undefined) return []
    if (field(field(part, "output"), "refused") !== undefined) return []
    const state = field(part, "state")
    const input = field(part, "input")
    return [
      {
        kind,
        query: text(field(input, kind === "read" ? "url" : "query")),
        running: state === "input-streaming" || state === "input-available",
        found: state === "output-available",
        error:
          state === "output-error"
            ? text(field(part, "errorText")).slice(0, 200) ||
              "The search failed."
            : undefined,
        results: resultsOf(kind, field(part, "output")),
      },
    ]
  })
}

export function sourcesOf(searches: Search[]): Source[] {
  const bySite = new Map<string, Source>()
  for (const result of searches.flatMap((search) => search.results))
    if (!bySite.has(result.site)) bySite.set(result.site, result)
  return [...bySite.values()]
}

export type SourceGroup = { label: string; sources: Source[] }

// The sources menu's groups: one per query searched or page read, each site once within it.
export function sourceGroupsOf(searches: Search[]): SourceGroup[] {
  return searches.flatMap((search) => {
    const bySite = new Map<string, Source>()
    for (const result of search.results)
      if (!bySite.has(result.site)) bySite.set(result.site, result)
    if (bySite.size === 0) return []
    const label = search.kind === "read" ? `Read ${search.query}` : search.query
    return [{ label, sources: [...bySite.values()] }]
  })
}

export function searchedLabel(searches: Search[], running: boolean) {
  const reading = searches.every((search) => search.kind === "read")
  if (running)
    return searches.some((s) => s.running && s.kind === "read")
      ? "Reading the page…"
      : "Searching the web…"
  const sites = sourcesOf(searches).length
  if (sites > 0) {
    const counted = `${sites} ${sites === 1 ? "site" : "sites"}`
    return reading ? `Read · ${counted}` : `Searched · ${counted}`
  }
  if (searches.some((search) => search.error !== undefined))
    return reading ? "Couldn't read the page" : "Couldn't search the web"
  if (searches.some((search) => search.found)) return "Searched · nothing found"
  return reading ? "Reading stopped" : "Search stopped"
}
