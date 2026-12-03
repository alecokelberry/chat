// DateField: ui-sdk's date picker as a hairline field you can type a date into, with a calendar in a popover, or a sheet from the bottom on a phone (presentation "auto"). Values are `YYYY-MM-DD` strings, no time zone.
import type * as React from "react"
import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  DatePicker,
  DatePickerContent,
  DatePickerInput,
  DatePickerTrigger,
} from "@ui-sdk/react/date-picker"
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

function DateField({
  value,
  onValueChange,
  ...props
}: Omit<
  React.ComponentProps<typeof DatePicker>,
  "mode" | "value" | "defaultValue" | "onValueChange" | "children"
> & {
  value: string | null
  onValueChange: (day: string | null) => void
}) {
  return (
    <DatePicker
      presentation="auto"
      value={value}
      onValueChange={(next) =>
        onValueChange(typeof next === "string" ? next : null)
      }
      {...props}
    >
      <div className="relative flex">
        <DatePickerInput className="h-10 w-full min-w-0 flex-1 rounded-item border border-border-strong bg-transparent ps-3 pe-10 field-text text-foreground tabular-nums outline-hidden selection:bg-secondary-active placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring" />
        <DatePickerTrigger
          render={<Button size="header" className="absolute end-1.5 top-1.5" />}
          aria-label="Choose date"
        >
          <CalendarIcon aria-hidden />
        </DatePickerTrigger>
      </div>
      <DatePickerContent
        sideOffset={4}
        className="flex flex-col gap-2 overflow-hidden border border-border-strong bg-popover p-3 text-popover-foreground outline-hidden data-[presentation=popover]:fixed data-[presentation=popover]:popup-motion data-[presentation=popover]:rounded-overlay data-[presentation=popover]:shadow-popover data-[presentation=sheet]:sheet-handle data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-overlay data-[presentation=sheet]:border-b-0 data-[presentation=sheet]:pt-2 data-[presentation=sheet]:safe-area-bottom data-[presentation=sheet]:sheet-bleed"
      >
        <div className="flex items-center justify-between">
          <CalendarPrevious render={<Button size="header" />}>
            <ChevronLeftIcon aria-hidden />
          </CalendarPrevious>
          <CalendarHeading className="text-sm font-medium" />
          <CalendarNext render={<Button size="header" />}>
            <ChevronRightIcon aria-hidden />
          </CalendarNext>
        </div>
        <CalendarGrid className="w-full">
          <CalendarWeekdays>
            {(index) => (
              <CalendarWeekday
                index={index}
                className="inline-flex size-9 items-center justify-center text-xs font-normal text-muted-foreground"
              />
            )}
          </CalendarWeekdays>
          <CalendarWeeks>
            {(cell) => (
              <CalendarDay
                value={cell.date}
                className="inline-flex size-9 press items-center justify-center rounded-full text-sm tabular-nums outline-hidden select-none hover:bg-secondary-hover focus-visible:ring-2 focus-visible:ring-ring data-outside:text-muted-foreground data-selected:bg-primary data-selected:text-primary-foreground data-today:font-medium data-unavailable:opacity-50"
              />
            )}
          </CalendarWeeks>
        </CalendarGrid>
      </DatePickerContent>
    </DatePicker>
  )
}

export { DateField }
