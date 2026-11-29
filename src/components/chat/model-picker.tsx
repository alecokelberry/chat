// The model picker: a Select in the composer for the next message's model (src/lib/ai/models.ts), a sheet on phones.
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { MODELS, type ModelKey } from "@/lib/ai/models"

const sorted = MODELS.toSorted((a, b) => a.fullName.localeCompare(b.fullName))
const items = MODELS.map((model) => ({ value: model.key, label: model.name }))

export function ModelPicker({
  value,
  onValueChange,
}: {
  value: ModelKey
  onValueChange: (model: ModelKey) => void
}) {
  const current = MODELS.find((model) => model.key === value)?.name ?? ""
  return (
    <Select<ModelKey>
      items={items}
      value={value}
      onValueChange={(model) => {
        if (model !== null) onValueChange(model)
      }}
    >
      <SelectTrigger aria-label={`Model: ${current}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {sorted.map((model) => (
          <SelectItem key={model.key} value={model.key} label={model.name}>
            {model.fullName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
