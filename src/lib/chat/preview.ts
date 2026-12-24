// A chat row's preview: the start of the chat's latest message, as plain text. D1 cuts the first
// PREVIEW_RAW characters (src/lib/chat/message-index.ts, latestTexts); previewOf takes the markdown
// out of that and cuts it to PREVIEW_MAX, so the Worker only tidies a few hundred characters a chat.

/** What D1 hands over for each chat: enough to survive a code block or a table before the first words. */
export const PREVIEW_RAW = 300

/** The most characters a preview shows (the row's two lines truncate it further). */
export const PREVIEW_MAX = 120

// Paired emphasis only (`**b**`, `*i*`, `~~s~~`): a lone `*` or `~` is the writer's own character.
const EMPHASIS =
  /(?<![\p{L}\p{N}*])(\*{1,3}|~~)(?=[^\s*~])([^\n]*?[^\s*~])\1(?![*~])/gu

const graphemes = new Intl.Segmenter()

/** A reply's first readable words with no markdown: fenced code and table rules dropped, link and image
 *  text kept without their address, marks (headings, quotes, bullets, paired emphasis, inline code, math
 *  delimiters, html tags) stripped,
 *  runs of whitespace one space. Null when nothing readable is left, such as a reply of only code. */
export function previewOf(raw: string): string | null {
  const plain = raw
    .replaceAll(
      /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(\n {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm,
      " "
    )
    .replaceAll(/^[\s|:-]*-[\s|:-]*$/gm, " ")
    .replaceAll(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, "$1")
    .replaceAll(/^[ \t]*(?:#{1,6}|>+|[-*+]|\d+[.)])[ \t]+/gm, "")
    .replaceAll(EMPHASIS, "$2")
    .replaceAll(EMPHASIS, "$2")
    .replaceAll(/\\[()[\]]|\$\$|<\/?[a-z][^>\n]*>/gi, "")
    .replaceAll(/`+|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")
    .replaceAll(/\|+/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim()
  if (plain === "") return null
  const letters = Array.from(graphemes.segment(plain), ({ segment }) => segment)
  return letters.slice(0, PREVIEW_MAX).join("").trimEnd()
}
