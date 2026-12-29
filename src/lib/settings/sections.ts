// Settings' groups by name. The window's controller opens it at one (scrolled to it on a computer, on its page on a phone; the planned in-app AI uses that); a new group adds itself here.

export type SectionId = "appearance" | "chats" | "usage"

export type Section = { id: SectionId; label: string }

export const SECTIONS: readonly Section[] = [
  { id: "appearance", label: "Appearance" },
  { id: "chats", label: "Chats" },
  { id: "usage", label: "Usage" },
]

export const isSectionId = (value: unknown): value is SectionId =>
  SECTIONS.some((section) => section.id === value)
