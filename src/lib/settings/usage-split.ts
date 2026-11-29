// Settings › Usage's numbers: each model's share of all tokens, in the picker's order, with models no
// longer offered folded into Other, last. Shares are rounded whole percents and may add up to 99 or 101.
import { MODELS } from "@/lib/ai/models"

type UsagePart = {
  key: string
  name: string
  slot: number
  tokens: number
  replies: number
  percent: number
}

export type UsageSplit = { tokens: number; replies: number; parts: UsagePart[] }

export function splitUsage(
  rows: readonly { model: string; replies: number; tokens: number }[]
): UsageSplit {
  const named = [
    ...MODELS.map((model) => ({ key: model.key, name: model.name })),
    { key: "other", name: "Other" },
  ]
  const known = new Set<string>(MODELS.map((model) => model.key))
  const totals = named.map(({ key, name }, index) => {
    const mine = rows.filter((row) =>
      key === "other" ? !known.has(row.model) : row.model === key
    )
    return {
      key,
      name,
      slot: index + 1,
      tokens: mine.reduce((total, row) => total + row.tokens, 0),
      replies: mine.reduce((total, row) => total + row.replies, 0),
    }
  })
  const tokens = totals.reduce((total, part) => total + part.tokens, 0)
  const replies = totals.reduce((total, part) => total + part.replies, 0)
  if (tokens === 0) return { tokens, replies, parts: [] }
  const used = totals.filter((part) => part.tokens > 0)
  return {
    tokens,
    replies,
    parts: used.map((part) => ({
      ...part,
      percent: Math.round((part.tokens / tokens) * 100),
    })),
  }
}
