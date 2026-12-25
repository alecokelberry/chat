// Search's actions on a computer (New chat, Settings, Switch theme): each a row of the Chats side's list with a note for the preview. A phone's Search has none.
import type { ComponentType } from "react"
import { SettingsIcon } from "lucide-react"

import type { SettingsController } from "@/components/settings/settings-dialog"
import { NewChatGlyph } from "@/components/ui/new-chat-glyph"
import { NEW_CHAT_SHORTCUT } from "@/components/ui/sidebar"
import { ThemeIcon } from "@/components/ui/theme-icon"

const ThemeActionIcon = () => (
  <ThemeIcon className="flex-none! [&_svg]:size-4.5" />
)

export const ACTIONS: readonly {
  value: string
  label: string
  to?: "/"
  shortcut?: string
  icon: ComponentType<{ "aria-hidden"?: boolean }>
  note: string
}[] = [
  {
    value: "action:new-chat",
    note: "Start a blank chat",
    label: "New chat",
    to: "/",
    shortcut: NEW_CHAT_SHORTCUT,
    icon: NewChatGlyph,
  },
  {
    value: "action:settings",
    note: "Account, appearance and usage",
    label: "Settings",
    icon: SettingsIcon,
  },
  {
    value: "action:theme",
    note: "Switch between light and dark",
    label: "Switch theme",
    shortcut: "d",
    icon: ThemeActionIcon,
  },
]

export type Action = (typeof ACTIONS)[number]

export const actionOf = (value: string): Action | undefined =>
  ACTIONS.find((action) => action.value === value)

export const ACTION_VALUES: ReadonlySet<string> = new Set(
  ACTIONS.map((action) => action.value)
)

/** What the host gives Search. */
export type PanelTools = {
  settings: SettingsController
}
