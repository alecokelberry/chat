// Settings' dialog and the controller that opens it at a group; the window (settings.tsx) is its own chunk, loaded when idle or on open.
import { lazy, Suspense, useEffect } from "react"

import type { Account } from "@/components/chat/account-row"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  createDialogController,
} from "@/components/ui/dialog"
import type { Customize } from "@/lib/ai/style"
import { whenIdle } from "@/lib/idle"
import { isSectionId, type SectionId } from "@/lib/settings/sections"

export const createSettingsController = () =>
  createDialogController<SectionId>()

export type SettingsController = ReturnType<typeof createSettingsController>

const load = () => import("@/components/settings/settings-window")
const Settings = lazy(() =>
  load().then(({ Settings }) => ({ default: Settings }))
)

export function SettingsDialog({
  controller,
  account,
  customize,
}: {
  controller: SettingsController
  account: Account
  customize: Customize
}) {
  useEffect(() => whenIdle(() => void load()), [])
  return (
    <Dialog controller={controller}>
      <DialogContent className="md:data-[presentation=dialog]:h-dialog-height">
        {(state) => (
          <Suspense
            fallback={<DialogTitle className="sr-only">Settings</DialogTitle>}
          >
            <Settings
              pages={{ account, customize }}
              first={isSectionId(state.payload) ? state.payload : "account"}
            />
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
  )
}
