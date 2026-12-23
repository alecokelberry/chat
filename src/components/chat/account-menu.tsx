// The sidebar's account row and its menu: Settings, Theme, Sign out.
// The rail shows the avatar alone, named in a tooltip.
import { LogOutIcon, SettingsIcon } from "lucide-react"

import type { SettingsController } from "@/components/settings/settings-dialog"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useToggleTheme } from "@/components/ui/preferences"
import { SidebarMenuButton } from "@/components/ui/sidebar"
import { ThemeIcon } from "@/components/ui/theme-icon"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { SIGN_OUT_CONFIRM, useSignOut } from "@/lib/auth/use-sign-out"
import { initialsOf } from "@/lib/settings/initials"

export type Account = { name: string; email: string }

export function AccountMenu({
  account,
  settings,
  tooltip = false,
}: {
  account: Account
  settings: SettingsController
  tooltip?: boolean
}) {
  const toggleTheme = useToggleTheme()
  const signOut = useSignOut()
  return (
    <>
      <DropdownMenu>
        <Tooltip disabled={!tooltip}>
          <TooltipTrigger
            render={
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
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
        <DropdownMenuContent
          side="top"
          data-theme-menu
          className={
            tooltip
              ? undefined
              : "data-[presentation=popover]:w-(--anchor-width)"
          }
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              {account.name}
              <small>{account.email}</small>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => void settings.open({ payload: "account" })}
          >
            <SettingsIcon aria-hidden />
            Settings
          </DropdownMenuItem>
          <DropdownMenuItem closeOnSelect={false} onSelect={toggleTheme}>
            <ThemeIcon />
            Theme
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            data-agent-confirm={SIGN_OUT_CONFIRM}
            onSelect={signOut}
          >
            <LogOutIcon aria-hidden />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
