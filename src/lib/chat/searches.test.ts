import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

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
  test("groups links under each query, each site once per query", () => {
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

  test("leaves out searches that found nothing or failed", () => {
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

const result = fc.record({
  title: fc.oneof(fc.string(), fc.integer()),
  url: fc.oneof(
    fc.webUrl(),
    fc.constantFrom(
      "javascript:alert(1)",
      "ftp://a.example/",
      "data:text/html,x",
      "not a link"
    )
  ),
  site: fc.constantFrom("a.example", "b.example", "c.example", ""),
})

it.prop([fc.array(fc.array(result, { maxLength: 8 }), { maxLength: 4 })])(
  "whatever was saved, sources are web links and each site shows once",
  (lists) => {
    const sources = sourcesOf(
      searchesOf(
        reply(
          lists.map((results) => ({
            type: "tool-webSearch",
            state: "output-available",
            output: { results },
          }))
        )
      )
    )
    for (const { url, site } of sources) {
      expect(url).toMatch(/^https?:\/\//)
      expect(site).not.toBe("")
    }
    const sites = sources.map((source) => source.site)
    expect(new Set(sites).size).toBe(sites.length)
  }
)
