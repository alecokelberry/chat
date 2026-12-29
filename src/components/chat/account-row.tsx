// The sidebar's account row: the avatar and name, which open Settings. The rail shows the avatar alone, named in a tooltip; the phone drawer's bottom bar shows it as a round glass button.
import type { SettingsController } from "@/components/settings/settings-dialog"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { SidebarMenuButton } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { initialsOf } from "@/lib/settings/initials"

export type Account = { name: string; email: string }

/** The account as a round glass button for the phone drawer's bottom bar: the avatar, named after the account. */
export function AccountButton({
  account,
  settings,
}: {
  account: Account
  settings: SettingsController
}) {
  return (
    <Button
      variant="glass"
      size="bar"
      aria-label={account.name}
      onClick={() => void settings.open()}
    >
      <Avatar aria-hidden className="size-full after:hidden">
        <AvatarFallback>{initialsOf(account.name)}</AvatarFallback>
      </Avatar>
    </Button>
  )
}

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
            onClick={() => void settings.open()}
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
