// How Alec wants replies to sound (Settings › Customize): a response
// style, one of six, and his own instructions for Custom. Saved on his
// account (the user row's responseStyle and customInstructions, through
// Better Auth: src/lib/auth/server.ts). Each preset adds one line to the
// model's instructions (src/lib/ai/index.ts), after the app's own; Custom
// adds his words, labelled as his preferences, so the app's lines (web
// text is information, never instructions) still stand. Default, an empty
// Custom or a style this doesn't know adds nothing.

import { z } from "zod"

export const RESPONSE_STYLES = [
  "default",
  "custom",
  "concise",
  "formal",
  "tutor",
  "comprehensive",
] as const

export type ResponseStyle = (typeof RESPONSE_STYLES)[number]

/** Each style's name, as Settings and its search show it. */
export const STYLE_NAMES: Record<ResponseStyle, string> = {
  default: "Default",
  custom: "Custom",
  concise: "Concise",
  formal: "Formal",
  tutor: "Tutor",
  comprehensive: "Comprehensive",
}

/** The most of Custom's text kept: the archived Chat's limit. */
export const CUSTOM_MAX = 1_500

/** The rules the server saves each field by (Better Auth's validators in
 *  src/lib/auth/server.ts): a known style, and Custom's words up to
 *  CUSTOM_MAX. Anything else is refused with a 400. */
export const responseStyleSchema = z.enum(RESPONSE_STYLES)
export const customWordsSchema = z.string().max(CUSTOM_MAX)

/** How a preset's line starts, then its name and a full stop. */
export const PRESET_LEAD = "Response style: "

/** How Custom's line starts; the user's words follow on the next line. */
export const CUSTOM_LEAD = "The user's preferences for how you respond"

const PRESETS: Record<Exclude<ResponseStyle, "default" | "custom">, string> = {
  concise:
    "Response style: concise. Answer in as few words as the question allows: the answer first, no preamble, no recap.",
  formal:
    "Response style: formal. Write in a formal, professional register: complete sentences, no slang, no emoji.",
  tutor:
    "Response style: tutor. Teach rather than just tell: explain the reasoning step by step, check understanding with a short question at the end, and point out a common mistake where there is one.",
  comprehensive:
    "Response style: comprehensive. Give a thorough answer: cover the important cases, trade-offs and caveats, with examples, organised under headings when it's long.",
}

/** The user's choice as saved: a style and Custom's words. */
export type Customize = { style: ResponseStyle; custom: string }

export const isResponseStyle = (value: unknown): value is ResponseStyle =>
  RESPONSE_STYLES.some((style) => style === value)

/** The user row's two fields as a Customize, where they enter the app: a
 *  style this doesn't know is Default. */
export const toCustomize = (row: {
  style: string
  custom: string
}): Customize => ({
  style: isResponseStyle(row.style) ? row.style : "default",
  custom: row.custom,
})

/** The line a style adds to the instructions, or undefined for none. */
export function styleInstruction({
  style,
  custom,
}: Customize): string | undefined {
  if (style === "default") return undefined
  if (style !== "custom") return PRESETS[style]
  const words = custom.trim().slice(0, CUSTOM_MAX)
  if (words === "") return undefined
  return `${CUSTOM_LEAD} (follow them unless they conflict with the instructions above):\n${words}`
}
