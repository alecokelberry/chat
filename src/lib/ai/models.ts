// The models Chat offers (docs/nvidia.md): names, a one-line blurb (under 40 characters, it must fit the picker) for the picker, NVIDIA id, vision support and thinking switch.
// Shared by the server and the composer's picker, so it imports only a tiny data reader.

import { field } from "@/lib/field"

export const MODELS = [
  {
    key: "super",
    blurb: "Everyday answers, reads images",
    name: "Super",
    fullName: "Nemotron 3.5 Super",
    id: "nvidia/nemotron-3.5-super-vl-120b-a12b",
    seesImages: true,
    chatTemplate: { enable_thinking: false },
  },
  {
    key: "ultra",
    blurb: "Thinks hard on tough questions",
    name: "Ultra",
    fullName: "Nemotron 3 Ultra",
    id: "nvidia/nemotron-3-ultra-550b-a55b",
    seesImages: false,
    chatTemplate: { enable_thinking: true },
  },
  {
    key: "nano-omni",
    blurb: "Small and quick, reads images",
    name: "Nano Omni",
    fullName: "Nemotron 3 Nano Omni",
    id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    seesImages: true,
    chatTemplate: { enable_thinking: false },
  },
  {
    key: "lightning",
    blurb: "Fastest replies",
    name: "Lightning",
    fullName: "Nemotron 3.5 Lightning",
    id: "nvidia/nemotron-3.5-lightning-30b-a3b",
    seesImages: false,
    chatTemplate: { enable_thinking: false },
  },
] as const

type Model = (typeof MODELS)[number]
export type ModelKey = Model["key"]

const [DEFAULT, , , LIGHTNING_MODEL] = MODELS
export const LIGHTNING = LIGHTNING_MODEL satisfies { key: "lightning" }

export const DEFAULT_MODEL: ModelKey = DEFAULT.key

type Messages = readonly { role: string; metadata?: unknown }[]

function lastAsked(messages: Messages, key: "model" | "timeZone"): unknown {
  return field(messages.findLast((m) => m.role === "user")?.metadata, key)
}

export function lastTimeZone(messages: Messages): string {
  const zone = lastAsked(messages, "timeZone")
  if (typeof zone !== "string" || zone.length > 64) return "UTC"
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
    }).resolvedOptions().timeZone
  } catch {
    return "UTC"
  }
}

export const lastModel = (messages: Messages): Model =>
  modelOf(lastAsked(messages, "model"))

export const modelOf = (key: unknown): Model =>
  MODELS.find((model) => model.key === key) ?? DEFAULT
