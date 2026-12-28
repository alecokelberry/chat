import { describe, expect, it, test } from "vitest"

import {
  searchedLabel,
  searchesOf,
  sourceGroupsOf,
  sourcesOf,
  type Search,
} from "@/lib/chat/searches"

const search = (over: Partial<Search>): Search => ({
  kind: "search",
  query: "q",
  running: false,
  found: true,
  error: undefined,
  results: [],
  ...over,
})
const hit = (site: string) => ({
  title: site,
  url: `https://${site}/`,
  site,
})

describe("sourceGroupsOf", () => {
  it("groups links under each query, each site once per query", () => {
    const groups = sourceGroupsOf([
      search({
        query: "news",
        results: [hit("a.com"), hit("a.com"), hit("b.com")],
      }),
      search({
        kind: "read",
        query: "https://b.com/x",
        results: [hit("b.com")],
      }),
    ])
    expect(groups.map((g) => g.label)).toEqual(["news", "Read https://b.com/x"])
    expect(groups[0]?.sources.map((s) => s.site)).toEqual(["a.com", "b.com"])
  })

  it("leaves out searches that found nothing or failed", () => {
    expect(
      sourceGroupsOf([search({}), search({ error: "no", found: false })])
    ).toEqual([])
  })
})

// A saved reply is data: its parts are whatever was stored.
const reply = (parts: unknown[]) => ({ parts })

test("a saved search keeps only web links, and counts each site once (examples)", () => {
  const searches = searchesOf(
    reply([
      {
        type: "tool-webSearch",
        toolCallId: "1",
        state: "output-available",
        input: { query: "q" },
        output: {
          results: [
            { title: "A", url: "https://a.example/1", site: "a.example" },
            { title: "A again", url: "https://a.example/2", site: "a.example" },
            { title: "Bad", url: "javascript:alert(1)", site: "bad.example" },
            { title: 7, url: "https://b.example/", site: "b.example" },
          ],
        },
      },
    ])
  )
  expect(
    searchesOf(
      reply([
        {
          type: "tool-webSearch",
          state: "output-available",
          output: { refused: "That's the 3 searches this reply can make." },
        },
      ])
    )
  ).toEqual([])
  expect(sourcesOf(searches)).toEqual([
    { title: "A", url: "https://a.example/1", site: "a.example" },
    { title: "b.example", url: "https://b.example/", site: "b.example" },
  ])
  expect(searchedLabel(searches, false)).toBe("Searched · 2 sites")
  expect(searchedLabel(searches.slice(0, 1), true)).toBe("Searching the web…")
  const empty = searchesOf(
    reply([
      {
        type: "tool-webSearch",
        state: "output-available",
        output: { results: [] },
      },
    ])
  )
  expect(searchedLabel(empty, false)).toBe("Searched · nothing found")
})
