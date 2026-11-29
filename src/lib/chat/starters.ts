// The starters: three fixed questions under a new chat's composer (fixed so server and browser render the
// same). One tap puts its words in the composer; nothing is sent.
import { CodeIcon, GlobeIcon, LightbulbIcon } from "lucide-react"
import type { LucideIcon } from "lucide-react"

export const STARTERS: { icon: LucideIcon; text: string }[] = [
  { icon: GlobeIcon, text: "What's in the news today?" },
  { icon: LightbulbIcon, text: "Explain how compound interest works" },
  { icon: CodeIcon, text: "Write a script that renames files in bulk" },
]
