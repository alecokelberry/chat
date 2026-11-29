// Where Tab goes in the ⌘K palette: the first row of the next section with rows (Shift+Tab, the previous),
// wrapping around.

export function nextSection(
  sections: readonly (readonly string[])[],
  value: string | null,
  step: 1 | -1
): string | undefined {
  const filled = sections.filter((section) => section.length > 0)
  if (filled.length === 0) return undefined
  const at = filled.findIndex(
    (section) => value !== null && section.includes(value)
  )
  const next =
    at === -1
      ? step === 1
        ? 0
        : filled.length - 1
      : (at + step + filled.length) % filled.length
  return filled[next]?.[0]
}
