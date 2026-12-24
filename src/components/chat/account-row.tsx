// The sidebar's account row: the avatar and name, which open Settings. The rail shows the avatar alone, named in a tooltip.
import type { SettingsController } from "@/components/settings/settings-dialog"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { SidebarMenuButton } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { initialsOf } from "@/lib/settings/initials"

export type Account = { name: string; email: string }

export function AccountRow({
  account,
  settings,
  tooltip = false,
}: {
  account: Account
  settings: SettingsController
  tooltip?: boolean
}) {
  return (
    <Tooltip disabled={!tooltip}>
      <TooltipTrigger
        render={
          <SidebarMenuButton
            variant="account"
            aria-label={tooltip ? account.name : undefined}
            onClick={() => void settings.open({ payload: "account" })}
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
  )
}
