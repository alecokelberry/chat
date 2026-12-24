import { fc, it } from "@fast-check/vitest"
import { expect, test } from "vitest"

import { PREVIEW_MAX, previewOf } from "@/lib/chat/preview"

test("markdown marks don't show", () => {
  expect(
    previewOf("# Plan\n\n- **Bold** and _soft_ with `code`\n> quoted\n1. first")
  ).toBe("Plan Bold and soft with code quoted first")
})

test("a link keeps its text and loses its address", () => {
  expect(
    previewOf("See [the docs](https://example.com/a) and ![a cat](c.png)")
  ).toBe("See the docs and a cat")
})

test("fenced code is dropped, closed or cut off", () => {
  expect(previewOf("Here:\n```ts\nconst a = 1\n```\nDone")).toBe("Here: Done")
  expect(previewOf("```ts\nconst a = 1\nconst b")).toBeNull()
  expect(previewOf("```\nonly code\n```")).toBeNull()
})

test("a table reads as its cells", () => {
  expect(previewOf("| Name | Role |\n| --- | :---: |\n| Ann | Dev |")).toBe(
    "Name Role Ann Dev"
  )
})

test("nothing readable gives null", () => {
  expect(previewOf("")).toBeNull()
  expect(previewOf(" \n\t ")).toBeNull()
  expect(previewOf("---")).toBeNull()
})

test("a lone star or tilde stays, paired emphasis goes", () => {
  expect(previewOf("5 * 3 = 15 and 2*4")).toBe("5 * 3 = 15 and 2*4")
  expect(previewOf("~5 min")).toBe("~5 min")
  expect(previewOf("**bold** and *it* and ~~gone~~")).toBe(
    "bold and it and gone"
  )
  expect(previewOf("**bold *nested* text**")).toBe("bold nested text")
})

test("underscores strip only as paired emphasis", () => {
  expect(previewOf("_soft_ and __bold__")).toBe("soft and bold")
  expect(previewOf("snake_case_name and _lone")).toBe(
    "snake_case_name and _lone"
  )
})

test("math delimiters and html tags don't show", () => {
  expect(previewOf("\\(x^2\\) is $$y$$")).toBe("x^2 is y")
  expect(previewOf("\\[a+b\\] done")).toBe("a+b done")
  expect(previewOf("<details><summary>Hi")).toBe("Hi")
  expect(previewOf("a < b and c > d")).toBe("a < b and c > d")
})

test("a cut never splits an emoji", () => {
  expect(previewOf("🦊".repeat(200))).toBe("🦊".repeat(PREVIEW_MAX))
})

it.prop([
  fc.oneof(
    fc.string({ unit: "binary", maxLength: 400 }),
    fc
      .array(
        fc.constantFrom(
          "```",
          "\n",
          " ",
          "|",
          "---",
          "#",
          "*",
          "_",
          "word",
          "[a](b)",
          "🦊",
          "> ",
          "- "
        ),
        { maxLength: 60 }
      )
      .map((parts) => parts.join(""))
  ),
])("a preview is short, trimmed, one line and free of fences", (raw) => {
  const preview = previewOf(raw)
  if (preview === null) return
  expect(
    Array.from(new Intl.Segmenter().segment(preview)).length
  ).toBeLessThanOrEqual(PREVIEW_MAX)
  expect(preview).toBe(preview.trim())
  expect(preview).not.toMatch(/\s{2}|[\n\t]/)
  expect(preview).not.toContain("```")
  expect(preview).not.toBe("")
})
