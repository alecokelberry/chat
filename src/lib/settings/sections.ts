// Settings' groups and each one's settings by name, for its search: a group matching by its label keeps all its settings, otherwise only the settings that match.
// A new group or setting adds itself here.

import { STYLE_NAMES } from "@/lib/ai/style"

export type SectionId = "account" | "appearance" | "customize" | "usage"

export type Section = {
  id: SectionId
  label: string
  settings: readonly string[]
}

export const SECTIONS: readonly Section[] = [
  {
    id: "account",
    label: "Account",
    settings: ["Name", "Email", "Sign out"],
  },
  {
    id: "appearance",
    label: "Appearance",
    settings: ["Theme", "Dark theme", "Accent color", "Wrap long code blocks"],
  },
  {
    id: "customize",
    label: "Customize",
    settings: [
      "Response style",
      "Custom instructions",
      ...Object.values(STYLE_NAMES),
    ],
  },
  {
    id: "usage",
    label: "Usage",
    settings: ["Tokens", "Replies", "Models"],
  },
]

export function findSections(query: string): readonly Section[] {
  const words = query.trim().toLocaleLowerCase()
  if (words === "") return SECTIONS
  const holds = (name: string) => name.toLocaleLowerCase().includes(words)
  return SECTIONS.flatMap((section) => {
    if (holds(section.label)) return [section]
    const settings = section.settings.filter(holds)
    return settings.length === 0 ? [] : [{ ...section, settings }]
  })
}

export const isSectionId = (value: unknown): value is SectionId =>
  SECTIONS.some((section) => section.id === value)
