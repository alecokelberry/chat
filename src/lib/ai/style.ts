// The response style (Settings › Customize): one of six presets, or Custom's own words, saved on the
// user row. Each adds a line to the model's instructions after the app's own (src/lib/ai/index.ts).

export const RESPONSE_STYLES = [
  "default",
  "custom",
  "concise",
  "formal",
  "tutor",
  "comprehensive",
] as const

export type ResponseStyle = (typeof RESPONSE_STYLES)[number]

export const STYLE_NAMES: Record<ResponseStyle, string> = {
  default: "Default",
  custom: "Custom",
  concise: "Concise",
  formal: "Formal",
  tutor: "Tutor",
  comprehensive: "Comprehensive",
}

export const CUSTOM_MAX = 1_500

export const PRESET_LEAD = "Response style: "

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

export type Customize = { style: ResponseStyle; custom: string }

export const isResponseStyle = (value: unknown): value is ResponseStyle =>
  RESPONSE_STYLES.some((style) => style === value)

export const toCustomize = (row: {
  style: string
  custom: string
}): Customize => ({
  style: isResponseStyle(row.style) ? row.style : "default",
  custom: row.custom,
})

export function styleInstruction({
  style,
  custom,
}: Customize): string | undefined {
  // Stryker disable next-line ConditionalExpression,StringLiteral: PRESETS has no "default", so without this line it still returns undefined; the line is for the type checker
  if (style === "default") return undefined
  if (style !== "custom") return PRESETS[style]
  const words = custom.trim().slice(0, CUSTOM_MAX)
  if (words === "") return undefined
  return `${CUSTOM_LEAD} (follow them unless they conflict with the instructions above):\n${words}`
}
