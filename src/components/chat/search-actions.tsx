// Search's actions (New Chat, Files, theme, Settings, Usage, sidebar, sign out): each a row of the Chats side's list with a note for the preview.
import type { ComponentType } from "react"
import {
  ChartNoAxesColumnIcon,
  FilesIcon,
  LogOutIcon,
  PanelLeftIcon,
  SettingsIcon,
} from "lucide-react"

import type { SettingsController } from "@/components/settings/settings-dialog"
import { NewChatGlyph } from "@/components/ui/new-chat-glyph"
import {
  NEW_CHAT_SHORTCUT,
  TOGGLE_SIDEBAR_SHORTCUT,
} from "@/components/ui/sidebar"
import { ThemeIcon } from "@/components/ui/theme-icon"
import { SIGN_OUT_CONFIRM } from "@/lib/auth/use-sign-out"

const ThemeActionIcon = () => (
  <ThemeIcon className="flex-none! [&_svg]:size-4.5" />
)

export const ACTIONS: readonly {
  value: string
  label: string
  to?: "/"
  shortcut?: string
  icon: ComponentType<{ "aria-hidden"?: boolean }>
  computerOnly?: true
  /** Runs without closing Search. */
  stays?: true
  confirm?: string
  note: string
}[] = [
  {
    value: "action:new-chat",
    note: "Start a blank chat",
    label: "New Chat",
    to: "/",
    shortcut: NEW_CHAT_SHORTCUT,
    icon: NewChatGlyph,
  },
  {
    value: "action:files",
    note: "Browse files and images from every chat",
    label: "Files",
    icon: FilesIcon,
    stays: true,
  },
  {
    value: "action:theme",
    note: "Switch between light and dark",
    label: "Change theme",
    shortcut: "d",
    icon: ThemeActionIcon,
  },
  {
    value: "action:settings",
    note: "Account, appearance and usage",
    label: "Open settings",
    icon: SettingsIcon,
  },
  {
    value: "action:usage",
    note: "Tokens used, by model",
    label: "Show usage",
    icon: ChartNoAxesColumnIcon,
  },
  {
    value: "action:sidebar",
    note: "Show or hide the chat list",
    label: "Toggle sidebar",
    shortcut: TOGGLE_SIDEBAR_SHORTCUT,
    icon: PanelLeftIcon,
    computerOnly: true,
  },
  {
    value: "action:sign-out",
    note: "End this session on this device",
    label: "Sign out",
    icon: LogOutIcon,
    confirm: SIGN_OUT_CONFIRM,
  },
]

export type Action = (typeof ACTIONS)[number]

export const actionOf = (value: string): Action | undefined =>
  ACTIONS.find((action) => action.value === value)

export const ACTION_VALUES: ReadonlySet<string> = new Set(
  ACTIONS.map((action) => action.value)
)

/** What the host gives Search; its Chats side adds `showFiles`. */
export type PanelTools = {
  settings: SettingsController
  toggleSidebar: () => void
}

export type ActionTools = PanelTools & {
  /** Switches Search to Files; `byKeys` when a key press chose it. */
  showFiles: (byKeys: boolean) => void
}
