// A person's initials for their avatar: the first word's first letter and the last's, upper-cased.
// Letters outside the BMP are kept whole.

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = (word: string | undefined) =>
    Array.from(Array.from(word ?? "")[0]?.toLocaleUpperCase() ?? "")[0] ?? ""
  return words.length > 1
    ? first(words[0]) + first(words.at(-1))
    : first(words[0])
}
