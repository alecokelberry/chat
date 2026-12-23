// EditActions: ✕ and ✓ at the end of a field being edited. Pressing one cancels mousedown to keep focus in the field, so its blur doesn't end the edit first.
import { CheckIcon, XIcon } from "lucide-react"
import type * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { keepFocus } from "@/lib/utils"

function EditAction({
  label,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            size="edit"
            aria-label={label}
            onMouseDown={keepFocus}
            {...props}
          />
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function EditActions({
  onCancel,
  onSave,
}: {
  onCancel: () => void
  onSave: () => void
}) {
  return (
    <span
      data-slot="edit-actions"
      className="flex shrink-0 items-center gap-0.5"
    >
      <EditAction label="Cancel" onClick={onCancel}>
        <XIcon aria-hidden />
      </EditAction>
      <EditAction label="Save" onClick={onSave}>
        <CheckIcon aria-hidden />
      </EditAction>
    </span>
  )
}

export { EditActions }
