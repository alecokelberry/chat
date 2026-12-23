// Meter: ui-sdk's meter as a thin neutral bar (ink on a quiet track, never the accent) whose value screen readers hear. Pass `aria-label` and `format`.
import type * as React from "react"
import {
  Meter as MeterPrimitive,
  MeterIndicator,
  MeterTrack,
} from "@ui-sdk/react/meter"

function Meter(
  props: Omit<React.ComponentProps<typeof MeterPrimitive>, "children">
) {
  return (
    <MeterPrimitive {...props}>
      <MeterTrack className="block h-1 w-full overflow-hidden rounded-full bg-secondary">
        <MeterIndicator className="block h-full rounded-full bg-primary" />
      </MeterTrack>
    </MeterPrimitive>
  )
}

export { Meter }
