// The model picker: a Select in the composer for the next message's model (src/lib/ai/models.ts).
// A popover above the pill on every screen, a phone included: each model shows its icon, name, full name with a one-line blurb, and a check on the chosen one.
import { EyeIcon, LightbulbIcon, SparklesIcon, ZapIcon } from "lucide-react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { MODELS, type ModelKey } from "@/lib/ai/models"
import { keepFocus } from "@/lib/utils"

const icons = {
  super: SparklesIcon,
  ultra: LightbulbIcon,
  "nano-omni": EyeIcon,
  lightning: ZapIcon,
} satisfies Record<ModelKey, typeof SparklesIcon>

const items = MODELS.map((model) => ({ value: model.key, label: model.name }))

export function ModelPicker({
  value,
  onValueChange,
  className,
}: {
  value: ModelKey
  onValueChange: (model: ModelKey) => void
  className?: string
}) {
  const current = MODELS.find((model) => model.key === value)?.name ?? ""
  return (
    <Select<ModelKey>
      items={items}
      presentation="popover"
      value={value}
      onValueChange={(model) => {
        if (model !== null) onValueChange(model)
      }}
    >
      <SelectTrigger
        aria-label={`Model: ${current}`}
        className={className}
        onMouseDown={keepFocus}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        align="start"
        side="top"
        className="data-[presentation=popover]:w-72"
      >
        {MODELS.map((model) => {
          const Icon = icons[model.key]
          return (
            <SelectItem key={model.key} value={model.key} label={model.name}>
              <span className="flex min-w-0 items-center gap-3 py-1">
                <Icon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="flex min-w-0 flex-col">
                  <span>{model.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {model.blurb}
                  </span>
                </span>
              </span>
            </SelectItem>
          )
        })}
      </SelectContent>
    </Select>
  )
}
