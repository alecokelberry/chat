// EditActions: ✕ and ✓ at the end of a field being edited, as InputGroup buttons that keep focus in the field. On touch the gap is 16px so their 40px touch areas (24px buttons plus 8px each side) don't overlap.
import { CheckIcon, XIcon } from "lucide-react"
import type * as React from "react"

import { InputGroupAddon, InputGroupButton } from "@/components/ui/input-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

function EditAction({
  label,
  ...props
}: React.ComponentProps<typeof InputGroupButton> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<InputGroupButton aria-label={label} {...props} />}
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
    <InputGroupAddon data-slot="edit-actions" className="pointer-coarse:gap-4">
      <EditAction label="Cancel" onClick={onCancel}>
        <XIcon aria-hidden />
      </EditAction>
      <EditAction label="Save" onClick={onSave}>
        <CheckIcon aria-hidden />
      </EditAction>
    </InputGroupAddon>
  )
}

export { EditActions }
