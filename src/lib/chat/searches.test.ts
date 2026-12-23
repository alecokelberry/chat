import { describe, expect, it } from "vitest"

import { sourceGroupsOf, type Search } from "@/lib/chat/searches"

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
