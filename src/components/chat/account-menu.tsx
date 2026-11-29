// The sidebar's account row and its menu: Settings, Theme, Feature tour, Sign out.
// The rail shows the avatar alone, named in a tooltip.
import { CompassIcon, LogOutIcon, SettingsIcon } from "lucide-react"

import type { SettingsController } from "@/components/chat/settings-dialog"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu"
import { useToggleTheme } from "@/components/ui/preferences"
import { SidebarRow } from "@/components/ui/sidebar"
import { ThemeIcon } from "@/components/ui/theme-icon"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { SIGN_OUT_CONFIRM, useSignOut } from "@/lib/auth/use-sign-out"
import { useOpenTour } from "@/lib/chat/use-open-tour"
import { initialsOf } from "@/lib/settings/initials"

export type Account = { name: string; email: string }

export function AccountMenu({
  account,
  settings,
  tooltip = false,
  onOpenChat,
}: {
  account: Account
  settings: SettingsController
  tooltip?: boolean
  onOpenChat?: () => void
}) {
  const toggleTheme = useToggleTheme()
  const signOut = useSignOut()
  const openTour = useOpenTour(onOpenChat)
  return (
    <>
      <Menu>
        <Tooltip disabled={!tooltip}>
          <TooltipTrigger
            render={
              <MenuTrigger
                render={
                  <SidebarRow
                    variant="account"
                    aria-label={tooltip ? account.name : undefined}
                  />
                }
              />
            }
          >
            <Avatar aria-hidden>
              <AvatarFallback>{initialsOf(account.name)}</AvatarFallback>
            </Avatar>
            <span>{account.name}</span>
          </TooltipTrigger>
          <TooltipContent side="right">{account.name}</TooltipContent>
        </Tooltip>
        <MenuContent
          side="top"
          data-theme-menu
          className={
            tooltip
              ? undefined
              : "data-[presentation=popover]:w-(--anchor-width)"
          }
        >
          <MenuGroup>
            <MenuGroupLabel>
              {account.name}
              <small>{account.email}</small>
            </MenuGroupLabel>
          </MenuGroup>
          <MenuSeparator />
          <MenuItem onSelect={() => void settings.open({ payload: "account" })}>
            <SettingsIcon aria-hidden />
            Settings
          </MenuItem>
          <MenuItem closeOnSelect={false} onSelect={toggleTheme}>
            <ThemeIcon />
            Theme
          </MenuItem>
          <MenuItem onSelect={openTour}>
            <CompassIcon aria-hidden />
            Feature tour
          </MenuItem>
          <MenuSeparator />
          <MenuItem data-agent-confirm={SIGN_OUT_CONFIRM} onSelect={signOut}>
            <LogOutIcon aria-hidden />
            Sign out
          </MenuItem>
        </MenuContent>
      </Menu>
    </>
  )
}
