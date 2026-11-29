// The webSearch tool: Keenable's search API (docs.keenable.ai), five results trimmed to title, address,
// site and snippet. Past SEARCH_LIMIT calls it refuses without asking Keenable; results join KnownAddresses.
import { env } from "cloudflare:workers"
import { tool } from "ai"
import { z } from "zod"

import { guarded, keenable } from "@/lib/ai/keenable"
import { mockSearch, type ToolAsk } from "@/lib/ai/mock"
import { siteOf, type KnownAddresses } from "@/lib/ai/web-address"

export const SEARCH_LIMIT = 3

const RESULTS = 5
const SNIPPET_CHARS = 600
const TIMEOUT_MS = 10_000

type SearchResult = {
  title: string
  url: string
  site: string
  snippet: string
}

const KeenableResults = z.object({
  results: z.array(
    z.object({
      title: z.string(),
      url: z.string(),
      snippet: z.string().optional(),
    })
  ),
})

function toResults(
  results: z.infer<typeof KeenableResults>["results"]
): SearchResult[] {
  return results.flatMap(({ title, url, snippet }) => {
    const site = siteOf(url)
    if (site === null) return []
    return [
      {
        title: title.slice(0, 200),
        url,
        site,
        snippet: (snippet ?? "").slice(0, SNIPPET_CHARS),
      },
    ]
  })
}

async function search(query: string, abortSignal: AbortSignal | undefined) {
  const json = await keenable(
    "search",
    {
      query,
      max_results: RESULTS,
      snippet_max_length: SNIPPET_CHARS,
      disable_cards: true,
    },
    TIMEOUT_MS,
    abortSignal
  )
  return toResults(KeenableResults.parse(json).results)
}

export const webSearch = (known: KnownAddresses, asked: ToolAsk) => {
  let left = SEARCH_LIMIT
  return tool({
    description:
      "Search the web. Use it when the question needs current or changing facts (news, prices, releases, schedules, scores, anything after your training) or when asked to search or look something up. Returns the top results with a snippet each.",
    inputSchema: z.object({
      query: z
        .string()
        .min(1)
        .max(400)
        .describe("What to search for, in plain words, as a person would"),
    }),
    execute: async ({ query }, { abortSignal }) => {
      if (left <= 0)
        return {
          refused: `That's the ${SEARCH_LIMIT} searches this reply can make. Answer from what you have.`,
        }
      left -= 1
      return guarded(
        "Search",
        {
          used: "This month's free web searches are used up.",
          failed: "The web search failed, so nothing was found.",
        },
        abortSignal,
        async () => {
          const results: SearchResult[] =
            env.MOCK_MODEL === "1"
              ? await mockSearch(query, abortSignal, asked)
              : await search(query, abortSignal)
          for (const { url, site, title, snippet } of results) {
            known.add(url)
            known.add(`${title}\n${snippet}`, site)
          }
          return { results }
        }
      )
    },
  })
}
