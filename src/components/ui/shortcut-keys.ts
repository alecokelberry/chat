// shortcutKeys: a hint as ui-sdk formats it for the platform split into one key per keycap: ["⌘", "K"], ["Ctrl", "K"].

const MAC_MODIFIERS = /^[⌘⇧⌥⌃]/u

export function shortcutKeys(hint: string): string[] {
  const text = hint.replace(/[\u2066-\u2069]/gu, "")
  if (text === "") return []
  if (text.includes("+")) return text.split("+")
  const keys: string[] = []
  let rest = text
  while (rest.length > 1 && MAC_MODIFIERS.test(rest)) {
    keys.push(rest.slice(0, 1))
    rest = rest.slice(1)
  }
  return [...keys, rest]
}
