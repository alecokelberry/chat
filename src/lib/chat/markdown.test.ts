import { fc, it } from "@fast-check/vitest"
import { describe, expect, test } from "vitest"

import { prepareMarkdown } from "@/lib/chat/markdown"

describe("math", () => {
  test("reads inline $…$ and \\(…\\) as math", () => {
    expect(prepareMarkdown("so $x^2$ here")).toBe("so $$x^2$$ here")
    expect(prepareMarkdown("so \\(x^2\\) here")).toBe("so $$x^2$$ here")
  })

  test("leaves prices as text", () => {
    expect(prepareMarkdown("it costs $5 and $10")).toBe("it costs $5 and $10")
  })

  test("leaves an escaped dollar sign alone", () => {
    expect(prepareMarkdown("\\$x\\$")).toBe("\\$x\\$")
  })

  test("puts a display formula on its own lines", () => {
    expect(prepareMarkdown("\\[x\\]")).toBe("$$\nx\n$$")
  })
})

describe("code", () => {
  test("names a fence's language the way Shiki does", () => {
    expect(prepareMarkdown("```ts\nconst x = 1\n```")).toBe(
      "```TypeScript\nconst x = 1\n```"
    )
  })

  test("keeps a language it can't highlight", () => {
    expect(prepareMarkdown("```nonsense\nx\n```")).toBe("```nonsense\nx\n```")
  })

  test("leaves money and math inside a fence alone", () => {
    const code = "```\n$x$ and \\(y\\) and $5 and $10\n```"
    expect(prepareMarkdown(code)).toBe(code)
  })

  test("treats an unclosed fence as code to the end", () => {
    const code = "```\n$x$"
    expect(prepareMarkdown(code)).toBe(code)
  })
})

describe("streaming", () => {
  test("holds back a fence line still being typed", () => {
    expect(prepareMarkdown("hello\n```ty", true)).toBe("hello")
  })

  test("holds back an inline formula that hasn't closed", () => {
    expect(prepareMarkdown("so $x^2", true)).toBe("so")
  })

  test("holds back a display formula that hasn't closed", () => {
    expect(prepareMarkdown("a\n\n$$\nx", true)).toBe("a")
  })

  test("holds back table rows until the delimiter row arrives", () => {
    expect(prepareMarkdown("a\n\n| h |", true)).toBe("a")
    const table = "a\n\n| h |\n| - |"
    expect(prepareMarkdown(table, true)).toBe(table)
  })

  test("holds back nothing when nothing is half-written", () => {
    expect(prepareMarkdown("plain words", true)).toBe("plain words")
    expect(prepareMarkdown("so $x$", true)).toBe("so $$x$$")
  })
})

describe("for any reply", () => {
  const reply = fc.string({
    unit: fc.constantFrom(..."ab $\\()[]|-`~\n:".split("")),
  })

  it.prop([reply])("never throws, even cut off at any point", (text) => {
    for (let end = 0; end <= text.length; end++) {
      prepareMarkdown(text.slice(0, end), true)
      prepareMarkdown(text.slice(0, end))
    }
  })

  it.prop([
    fc.string({ unit: fc.constantFrom(..."ab $\\()[]|-:\n".split("")) }),
  ])("keeps a fenced block's lines exactly", (body) => {
    const code = body
    const out = prepareMarkdown(`\`\`\`\n${code}\n\`\`\``)
    expect(out).toBe(`\`\`\`\n${code}\n\`\`\``)
  })
})

test("writes math as remark-math reads it and names languages (examples)", () => {
  expect(prepareMarkdown("Area $\\pi r^2$ and \\(e^x\\).")).toBe(
    "Area $$\\pi r^2$$ and $$e^x$$."
  )
  expect(prepareMarkdown("\\[\nx^2\n\\]")).toBe("$$\nx^2\n$$")
  expect(prepareMarkdown("\\[ x^2 \\]")).toBe("$$\nx^2\n$$")
  expect(prepareMarkdown("$$x^2$$")).toBe("$$\nx^2\n$$")
  expect(prepareMarkdown("$$\nx^2\n$$")).toBe("$$\nx^2\n$$")
  expect(prepareMarkdown("| a | $x$ |")).toBe("| a | $$x$$ |")
  expect(prepareMarkdown("$5 or $10, and $x^2$ too")).toBe(
    "$5 or $10, and $$x^2$$ too"
  )
  expect(prepareMarkdown("- one\n  \\[\n  x\n  \\]")).toBe(
    "- one\n  $$\n  x\n  $$"
  )
  expect(prepareMarkdown("```ts\nconst a = 1\n```")).toBe(
    "```TypeScript\nconst a = 1\n```"
  )
  expect(prepareMarkdown("```elixir\nx\n```")).toBe("```Elixir\nx\n```")
  expect(prepareMarkdown("```nosuchlang\nx\n```")).toBe("```nosuchlang\nx\n```")

  // While streaming, the unfinished pieces at the end wait.
  const held = (text: string) => prepareMarkdown(text, true)
  expect(held("Some code:\n```Type")).toBe("Some code:")
  expect(held("Euler: \\(e^{i")).toBe("Euler:")
  expect(held("So $x^")).toBe("So")
  expect(held("It costs $5")).toBe("It costs $5")
  expect(held("Then:\n\n$$\n\\int_0")).toBe("Then:")
  expect(held("A table:\n\n| a | b |\n| -")).toBe("A table:")
  expect(held("A table:\n\n| a | b |\n")).toBe("A table:")
  expect(held("| a | b |\n| - | - |\n| 1 |")).toBe(
    "| a | b |\n| - | - |\n| 1 |"
  )
  expect(held("```text\necho $x\n| a |")).toBe("```text\necho $x\n| a |")

  for (const text of [
    "It costs $5 and $10.",
    "From $5-$10, or $20/$30.",
    "A \\$ sign, and $ alone.",
    "Run `echo $HOME $PATH`.",
    "```sh-session\necho $x$\n\\[\n```",
  ]) {
    expect(prepareMarkdown(text)).toBe(text)
  }
})

/** The cases below were each written to pin one rule of prepareMarkdown, checked by hand. */
test.each([
  [
    "~~~js\ncode\n```\nstill $x$\n~~~\nafter $y$",
    "~~~JavaScript\ncode\n```\nstill $x$\n~~~\nafter $$y$$",
  ],
  ["````\n```\n$x$\n````\n$y$", "````\n```\n$x$\n````\n$$y$$"],
  [
    "```\n``` not closing\n$x$\n```\n$y$",
    "```\n``` not closing\n$x$\n```\n$$y$$",
  ],
  ["  ```\n  $x$\n  ```\n$y$", "  ```\n  $x$\n  ```\n$$y$$"],
  ["~~~\n$x$\n```\n$y$", "~~~\n$x$\n```\n$y$"],
  ["```ts   a   b\ncode\n```", "```TypeScript a b\ncode\n```"],
  ["  ```ts\ncode\n```", "  ```TypeScript\ncode\n```"],
  ["- item\n  $$\n  x\n  $$", "- item\n  $$\n  x\n  $$"],
  ["$$\nx + y $$", "$$\nx + y \n$$"],
  ["$$ x\ny $$", "$$\nx\ny \n$$"],
  ["$$ x\ny\n$$", "$$\nx\ny\n$$"],
  ["\\[ x\ny \\]", "$$\nx\ny \n$$"],
  ["\\[\nx\n\\]\n$y$", "$$\nx\n$$\n$$y$$"],
  ["$$\n$$", "$$\n$$"],
  ["$$x$$", "$$\nx\n$$"],
  ["  \\[x\\]", "  $$\n  x\n  $$"],
  ["$$a$$b$$", "$$a$$b$$"],
  ["$$ x \\]", "$$\nx \\]"],
  ["\\[a\\]b\\]", "$$a$$b\\]"],
  ["$$  $$", "$$  $$"],
  ["`$x$` and $y$", "`$x$` and $$y$$"],
  ["``a ` $x$ `` $y$", "``a ` $x$ `` $$y$$"],
  ["`$x$ rest $y$", "`$x$ rest $y$"],
  ["\\$5 and \\$6", "\\$5 and \\$6"],
  ["\\$ $y$", "\\$ $$y$$"],
  ["$a \\$ b$", "$$a \\$ b$$"],
  ["$ x$", "$ x$"],
  ["$x $", "$x $"],
  ["$5 and $6", "$5 and $6"],
  ["$x$5", "$x$5"],
  ["$5", "$5"],
  ["$x", "$x"],
  ["\\(x\\) and \\[y\\] and $$z$$", "$$x$$ and $$y$$ and $$z$$"],
  ["\\(  \\) and \\(x", "\\(  \\) and \\(x"],
])("prepares %j", (text, expected) => {
  expect(prepareMarkdown(text)).toBe(expected)
})

test.each([
  ["Text\n``", "Text"],
  ["Text\n```py", "Text"],
  ["Text\n~", "Text"],
  ["Text\n~~~ py", "Text"],
  ["Text\n```py x`", "Text\n```Python x`"],
  ["a $x", "a"],
  ["a `$x", "a `$x"],
  ["a \\(x\\) $y", "a $$x$$"],
  ["```py\n$x", "```Python\n$x"],
  ["$$\nx", ""],
  ["\\[\nx", ""],
  ["| a | b |\n| - | - |\n| 1 | 2 |", "| a | b |\n| - | - |\n| 1 | 2 |"],
  ["| a | b |\n| - | - |\n", "| a | b |\n| - | - |\n"],
  ["| a | b |\n| - |", ""],
  ["| a | b |\n", ""],
  ["   | a | b |", ""],
  ["    | a | b |", "    | a | b |"],
  ["x\n\n| a | b |  \n| - | - |", "x\n\n| a | b |  \n| - | - |"],
  ["| a | b |\n|:-|-:|\n| 1", "| a | b |\n|:-|-:|\n| 1"],
  ["| a |\n| - | - |", ""],
  ["a | b\n| - | - |", "a | b"],
  ["text\n\n", "text\n\n"],
  ["a $x$\n$y", "a $$x$$"],
  ["$$\nx\n$$\nafter $y", "$$\nx\n$$\nafter"],
])("while streaming, prepares %j", (text, expected) => {
  expect(prepareMarkdown(text, true)).toBe(expected)
})
