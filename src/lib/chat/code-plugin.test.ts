import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { createCodePlugin } from "@/lib/chat/code-plugin"

const plugin = createCodePlugin({
  themes: ["github-light-high-contrast", "github-dark-default"],
})

/** Highlights `code` and waits for the result. */
function highlight(code: string, isIncomplete: boolean) {
  return new Promise<NonNullable<ReturnType<typeof plugin.highlight>>>(
    (resolve) => {
      const now = plugin.highlight(
        {
          code,
          language: "typescript",
          themes: plugin.getThemes(),
          isIncomplete,
        },
        resolve
      )
      if (now) resolve(now)
    }
  )
}

const text = (result: Awaited<ReturnType<typeof highlight>>) =>
  result.tokens.map((line) => line.map((t) => t.content).join(""))

describe("code plugin", () => {
  test("knows aliases and rejects unknown languages", () => {
    expect(plugin.supportsLanguage("ts")).toBe(true)
    expect(plugin.supportsLanguage("TypeScript")).toBe(true)
    expect(plugin.supportsLanguage("no-such-language")).toBe(false)
  })

  it.prop(
    [fc.array(fc.string({ maxLength: 20 }), { maxLength: 6 }), fc.nat()],
    { numRuns: 30 }
  )("keeps every line of the code, whole or streamed", async (lines, cut) => {
    const code = lines.join("\n")
    await highlight(code.slice(0, cut % (code.length + 1)), true)
    const streamed = await highlight(code, true)
    expect(text(streamed)).toEqual(code.split("\n"))
    expect((await highlight(code, false)).tokens).toEqual(streamed.tokens)
  })
})
