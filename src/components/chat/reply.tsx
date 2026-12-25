// A reply's markdown, code and math, rendered in the browser only: thread.tsx loads it lazily, so the Worker carries none of it.
// Streamdown's own classes (prefix "sd") are switched off: styles/prose.css and the ui-sdk overrides (code-block.tsx, table-actions.tsx) style it.
import { use, useEffect, useState } from "react"
import { Streamdown } from "streamdown"

import { Code } from "@/components/chat/reply-code"
import { Table } from "@/components/chat/table-actions"
import { createCodePlugin } from "@/lib/chat/code-plugin"
import { prepareMarkdown } from "@/lib/chat/markdown"
import { useSmoothText } from "@/lib/chat/smooth-text"
import { whenIdle } from "@/lib/idle"
import { cn } from "@/lib/utils"

const code = createCodePlugin({
  themes: ["github-light-high-contrast", "github-dark-default"],
})
const plugins = { code }
const components = { code: Code, table: Table }

// The warm-up tokenizes a real sample: Shiki compiles each grammar rule on first use, which was most of the first block's freeze.
// It runs as a streaming block, one more line each time, with a timer between steps (the first only loads the grammar), so a tap
// on a phone waits for one short step, not one 1.2 s task (#636).
const WARM_UP = `// Warm-up sample
import { useState } from "react"
export interface User { id: number; name?: string }
export async function load<T extends User>(id: number): Promise<T | null> {
  const res = await fetch(\`/api/\${id}\`, { method: "GET" })
  if (!res.ok) return null
  const items: string[] = [1, 2.5, 0xff].map((n) => String(n))
  return (await res.json()) as T
}
class Box { private v = 0; get value() { return this.v } }
`.split("\n")
function warmUp(lines = 0) {
  if (lines > WARM_UP.length) return
  code.highlight(
    {
      code: WARM_UP.slice(0, lines).join("\n"),
      language: "typescript",
      themes: code.getThemes(),
      isIncomplete: true,
    },
    () => void setTimeout(() => warmUp(lines + 1), 0)
  )
}
whenIdle(() => warmUp())
const linkSafety = { enabled: false }
// Each new word fades in once (styles/app.css has the keyframes and the Reduce Motion rule).
const animated = {
  animation: "fadeIn",
  duration: 180,
  easing: "var(--ease-standard)",
  sep: "word",
} as const

type Plugins = {
  code: typeof code
  math?: (typeof import("@streamdown/math"))["math"]
}
let withMath: Plugins | undefined
let loading: Promise<Plugins> | undefined

function loadMath() {
  loading ??= import("@/components/chat/reply-math").then(
    ({ math }) => (withMath = { code, math }),
    (error: unknown) => {
      loading = undefined
      throw error
    }
  )
  return loading
}

const hasMath = (markdown: string) => markdown.includes("$$")

function usePlugins(markdown: string, live: boolean) {
  const needed = hasMath(markdown)
  const [, loaded] = useState(0)
  useEffect(() => {
    if (needed && withMath === undefined)
      loadMath().then(
        () => loaded((n) => n + 1),
        () => undefined
      )
  }, [needed])
  if (!needed) return { plugins, markdown }
  if (withMath !== undefined) return { plugins: withMath, markdown }
  if (!live) return { plugins: use(loadMath()), markdown }
  return {
    plugins,
    markdown: markdown.slice(0, markdown.indexOf("$$")).trimEnd(),
  }
}

export default function Reply({
  text,
  streaming,
  stopped,
}: {
  text: string
  streaming: boolean
  stopped: boolean
}) {
  const shown = useSmoothText(text, { streaming, stopped })
  const live = !stopped && (streaming || !shown.done)
  const [streamed, setStreamed] = useState(live)
  if (live && !streamed) setStreamed(true)
  const prepared = prepareMarkdown(shown.text, live)
  const { plugins, markdown } = usePlugins(prepared, live)
  return (
    <div
      className={cn(
        "typeset typeset-docs",
        live && "stream-caret",
        streamed && "wrap-plain"
      )}
    >
      <Streamdown
        prefix="sd"
        plugins={plugins}
        components={components}
        animated={animated}
        isAnimating={live}
        controls={false}
        linkSafety={linkSafety}
        lineNumbers={false}
        codeBlockMaxHeight={0}
        tableMaxHeight={0}
      >
        {markdown}
      </Streamdown>
    </div>
  )
}
