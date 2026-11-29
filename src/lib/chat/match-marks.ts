// How Search's matches mark their words: the server's snippet wraps each in MATCH_START/MATCH_END and
// marksOf splits it back. Apart from the index so the browser doesn't load the database code.

export const MATCH_START = "\u0001"
export const MATCH_END = "\u0002"

export function marksOf(snippet: string): { text: string; match: boolean }[] {
  return snippet
    .split(MATCH_START)
    .flatMap((piece, index) => {
      if (index === 0) return [{ text: piece, match: false }]
      const [match = "", rest = ""] = piece.split(MATCH_END)
      return [
        { text: match, match: true },
        { text: rest, match: false },
      ]
    })
    .filter((segment) => segment.text !== "")
}
