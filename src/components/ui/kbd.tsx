// Kbd: a keycap, one per key. ui-sdk has no keycap part, so this is a shadcn-style <kbd>.
// Hint text and the trigger's aria-keyshortcuts stay ui-sdk's (useShortcutHint, TooltipShortcut).
import type * as React from "react"
import { useShortcutHint } from "@ui-sdk/react/shortcuts"

import { shortcutKeys } from "@/components/ui/shortcut-keys"
import { cn } from "@/lib/utils"

function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-secondary px-1 font-sans text-xs text-muted-foreground select-none",
        className
      )}
      {...props}
    />
  )
}

function KbdShortcut({
  hint,
  className,
}: {
  hint: string
  className?: string
}) {
  return (
    <span
      data-slot="kbd-group"
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center gap-1 [@media(not_(any-pointer:fine))]:hidden",
        className
      )}
    >
      {shortcutKeys(hint).map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
    </span>
  )
}

function KbdKeys({
  shortcut,
  className,
}: {
  shortcut: string
  className?: string
}) {
  return (
    <KbdShortcut hint={useShortcutHint(shortcut).text} className={className} />
  )
}

export { Kbd, KbdKeys, KbdShortcut }
