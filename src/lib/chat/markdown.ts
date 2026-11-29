// A reply's markdown readied for the renderer, line by line outside code: math rewritten to remark-math's
// `$$` forms (Pandoc's rule for single `$`), fence languages named as Shiki names them, and half-written
// pieces held back while streaming (holdPartial). Pure, so it runs on every streamed word.

import { bundledLanguagesInfo } from "shiki"

const FENCE_OPEN = /^(\s{0,3})(`{3,}|~{3,})(.*)$/

const LANGUAGES = new Map(
  bundledLanguagesInfo.flatMap(({ id, name, aliases = [] }) =>
    [id, ...aliases].includes(name.toLowerCase())
      ? [id, ...aliases].map((key) => [key, name] as const)
      : []
  )
)

type Close = "$$" | "\\]"
type Display = { close: Close; indent: string }
type State = { fence?: string; display?: Display }

export function prepareMarkdown(text: string, streaming = false): string {
  const out: string[] = []
  let state: State = {}
  for (const line of (streaming ? holdPartial(text) : text).split("\n")) {
    const next = nextState(state, line)
    out.push(...rewriteLine(line, state, next))
    state = next
  }
  return out.join("\n")
}

const FENCE_LINE = /^\s{0,3}(?:(?:`{3,}|~{3,})[^`\n]*|`{1,2}|~{1,2})$/
const TABLE_ROW = /^\s{0,3}\|/
const TABLE_DELIMITER = /^\s{0,3}\|?(?:\s*:?-+:?\s*\|)*\s*:?-+:?\s*\|?\s*$/

function holdPartial(text: string): string {
  const lines = text.split("\n")
  const last = lines.at(-1) ?? ""
  if (FENCE_LINE.test(last)) return cut(text, text.length - last.length)
  let state: State = {}
  let offset = 0
  let opened = 0
  for (const line of lines) {
    const next = nextState(state, line)
    if (state.display === undefined && next.display !== undefined) {
      opened = offset
    }
    state = next
    offset += line.length + 1
  }
  if (state.display !== undefined) return cut(text, opened)
  if (state.fence !== undefined) return text
  const open = openInline(last)
  if (open !== undefined) return cut(text, text.length - last.length + open)
  return holdTableRows(text, lines)
}

function cut(text: string, end: number) {
  return text.slice(0, end).trimEnd()
}

function holdTableRows(text: string, lines: string[]): string {
  const end =
    (lines.at(-1) ?? "").trim() === "" ? lines.length - 1 : lines.length
  let start = end
  while (start > 0 && TABLE_ROW.test(lines[start - 1] ?? "")) start--
  if (start === end || isTable(lines.slice(start))) return text
  return lines.slice(0, start).join("\n").trimEnd()
}

function isTable([header = "", delimiter = ""]: string[]) {
  return (
    TABLE_DELIMITER.test(delimiter) &&
    cellCount(delimiter) === cellCount(header)
  )
}

function cellCount(row: string) {
  return row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").length
}

function nextState(state: State, line: string): State {
  const mark = FENCE_OPEN.exec(line)?.[2]
  if (state.fence !== undefined) {
    return closesFence(line, mark, state.fence) ? {} : state
  }
  if (state.display !== undefined) {
    return line.trimEnd().endsWith(state.display.close) ? {} : state
  }
  if (mark !== undefined) return { fence: mark }
  const close = opensDisplay(line.trim())
  if (close === undefined) return {}
  return { display: { close, indent: /^\s*/.exec(line)?.[0] ?? "" } }
}

function opensDisplay(trimmed: string): Close | undefined {
  if (trimmed.startsWith("$$"))
    return trimmed.slice(2).includes("$$") ? undefined : "$$"
  if (trimmed.startsWith("\\["))
    return trimmed.includes("\\]") ? undefined : "\\]"
  return undefined
}

function closesFence(line: string, mark: string | undefined, fence: string) {
  return (
    mark !== undefined &&
    mark[0] === fence[0] &&
    mark.length >= fence.length &&
    line.trim() === mark
  )
}

function rewriteLine(line: string, before: State, after: State): string[] {
  if (before.fence !== undefined) return [line]
  if (after.fence !== undefined) return [nameLanguage(line)]
  if (before.display === undefined) return proseLine(line, after.display)
  if (after.display !== undefined) return [line]
  const body = line.trimEnd().slice(0, -2)
  const close = `${before.display.indent}$$`
  return body.trim() ? [body, close] : [close]
}

function proseLine(line: string, opens: Display | undefined): string[] {
  const indent = /^\s*/.exec(line)?.[0] ?? ""
  const trimmed = line.trim()
  if (opens !== undefined) {
    const rest = trimmed.slice(2).trim()
    return rest ? [`${indent}$$`, `${indent}${rest}`] : [`${indent}$$`]
  }
  if (isWholeFormula(trimmed)) {
    return [
      `${indent}$$`,
      `${indent}${trimmed.slice(2, -2).trim()}`,
      `${indent}$$`,
    ]
  }
  return [inlineMath(line)]
}

function nameLanguage(line: string) {
  const [, indent = "", mark = "", info = ""] = FENCE_OPEN.exec(line) ?? []
  const [language = "", ...meta] = info.trim().split(/\s+/)
  const name = LANGUAGES.get(language.toLowerCase())
  if (name === undefined) return line
  return `${indent}${mark}${[name, ...meta].join(" ")}`
}

function isWholeFormula(trimmed: string) {
  const body = trimmed.slice(2, -2)
  if (body.trim() === "") return false
  if (trimmed.startsWith("$$"))
    return trimmed.endsWith("$$") && !body.includes("$$")
  return (
    trimmed.startsWith("\\[") &&
    trimmed.endsWith("\\]") &&
    !body.includes("\\]")
  )
}

function inlineMath(line: string): string {
  let text = ""
  for (let i = 0; i < line.length;) {
    const step = inlineStep(line, i)
    text += step.text
    i = step.next
  }
  return text
}

function openInline(line: string): number | undefined {
  for (let i = 0; i < line.length;) {
    const step = inlineStep(line, i)
    if (step.open === true) return i
    i = step.next
  }
  return undefined
}

type Step = { text: string; next: number; open?: boolean }

function inlineStep(line: string, i: number): Step {
  const ticks = /^`+/.exec(line.slice(i))?.[0]
  if (ticks !== undefined) {
    const end = findTicks(line, i + ticks.length, ticks.length)
    const next = end === -1 ? line.length : end + ticks.length
    return { text: line.slice(i, next), next }
  }
  if (line.startsWith("\\$", i)) return { text: "\\$", next: i + 2 }
  const span = delimitedSpan(line, i) ?? dollarSpan(line, i)
  if (span === "open") return { text: line[i] ?? "", next: i + 1, open: true }
  if (span !== undefined) return { text: `$$${span.body}$$`, next: span.end }
  return { text: line[i] ?? "", next: i + 1 }
}

type Span = { body: string; end: number } | "open" | undefined

const DELIMITERS = [
  ["\\(", "\\)"],
  ["\\[", "\\]"],
  ["$$", "$$"],
] as const

function delimitedSpan(line: string, i: number): Span {
  const pair = DELIMITERS.find(([start]) => line.startsWith(start, i))
  if (pair === undefined) return undefined
  const close = line.indexOf(pair[1], i + 2)
  if (close === -1) return "open"
  const body = line.slice(i + 2, close).trim()
  return body ? { body, end: close + 2 } : undefined
}

function dollarSpan(line: string, i: number): Span {
  const first = line[i + 1] ?? ""
  if (line[i] !== "$" || !/\S/.test(first)) return undefined
  const j = nextDollar(line, i + 2)
  if (j === -1) return /\d/.test(first) ? undefined : "open"
  const closes = /\S/.test(line[j - 1] ?? "") && !/\d/.test(line[j + 1] ?? "")
  return closes ? { body: line.slice(i + 1, j), end: j + 1 } : undefined
}

function nextDollar(line: string, from: number) {
  let j = line.indexOf("$", from)
  while (j !== -1 && line[j - 1] === "\\") j = line.indexOf("$", j + 1)
  return j
}

function findTicks(line: string, from: number, count: number) {
  for (let j = from; j < line.length; j++) {
    if (line[j] !== "`") continue
    let n = 0
    while (line[j + n] === "`") n++
    if (n === count) return j
    j += n - 1
  }
  return -1
}
