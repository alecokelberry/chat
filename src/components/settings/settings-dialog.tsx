// Settings' dialog and the controller that opens it at a group; the window (settings.tsx) is its own chunk, loaded when idle or on open.
import { lazy, Suspense, useEffect, useState } from "react"

import type { Account } from "@/components/chat/account-row"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  createDialogController,
} from "@/components/ui/dialog"
import type { Customize } from "@/lib/ai/style"
import { useBackCloses } from "@/lib/back-closes"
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
  const [open, setOpen] = useState(false)
  useBackCloses(open, () => controller.close())
  return (
    <Dialog controller={controller} onOpenChange={setOpen}>
      <DialogContent className="md:data-[presentation=dialog]:h-dialog-height">
        {(state) => (
          <Suspense
            fallback={<DialogTitle className="sr-only">Settings</DialogTitle>}
          >
            <Settings
              pages={{ account, customize }}
              open={open}
              first={isSectionId(state.payload) ? state.payload : undefined}
            />
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
  )
}
