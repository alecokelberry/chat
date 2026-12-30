// TabBar: the phone's Chat and Files tabs under the composer, two round icon tabs over ui-sdk's Tabs (no panels: choosing one opens its screen).
// A pill (TabsIndicator) slides to the current tab by translate alone; a tap also pops the tab's name up for about a second, since the icons carry no text.
// One bar for the whole shell, never moved by a screen: Files is a screen above the page, not a sheet over the bar. Hidden while a text field has focus on a touch screen (its keyboard is rising or up: focus changes at once, ui-sdk's data-keyboard lags the keyboard closing by ~0.3 s and made the bar pop in after the composer settled), and padded above the home indicator.
import { useEffect, useRef, useState } from "react"
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsTab,
  TabsTabIcon,
} from "@ui-sdk/react/tabs"
import { FilesIcon } from "lucide-react"

import { ChatIcon } from "@/components/ui/chat-icons"
import { cn } from "@/lib/utils"

export type AppTab = "chat" | "files"

const TABS = [
  { value: "chat", label: "Chat", Icon: ChatIcon },
  { value: "files", label: "Files", Icon: FilesIcon },
] as const

/** How long a tapped tab's name stays up. */
const TIP_MS = 1000

export function TabBar({
  value,
  onValueChange,
  className,
}: {
  value: AppTab
  onValueChange: (tab: AppTab) => void
  className?: string
}) {
  const [tip, setTip] = useState<AppTab | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        if (next === "chat" || next === "files") onValueChange(next)
      }}
      data-slot="tab-bar"
      data-toast-avoid
      className={cn(
        "flex shrink-0 justify-center bg-background px-4 pt-1 pb-bar typing:hidden",
        className
      )}
    >
      <TabsList aria-label="Chat or Files" className="relative flex gap-14">
        <TabsIndicator className="absolute inset-y-0 left-0 w-(--active-tab-width) translate-x-(--active-tab-left) rounded-full bg-foreground/9 transition-transform duration-pane ease-spring not-data-visible:opacity-0 data-[activation-direction=none]:transition-none motion-reduce:transition-none" />
        {TABS.map(({ value: tab, label, Icon }) => (
          <TabsTab
            key={tab}
            value={tab}
            onClick={() => {
              setTip(tab)
              clearTimeout(timer.current)
              timer.current = setTimeout(() => setTip(null), TIP_MS)
            }}
            className="relative grid h-11 w-19 press place-items-center rounded-full text-muted-foreground outline-hidden select-none focus-visible:ring-2 focus-visible:ring-ring aria-selected:text-foreground"
          >
            <TabsTabIcon>
              <Icon className="size-5.5" />
            </TabsTabIcon>
            <span className="sr-only">{label}</span>
            {tip === tab && (
              <span
                aria-hidden
                data-slot="tab-tip"
                className="tab-tip pointer-events-none absolute bottom-full mb-1 rounded-full bg-foreground px-2.5 py-1 text-label font-medium whitespace-nowrap text-background"
              >
                {label}
              </span>
            )}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  )
}
