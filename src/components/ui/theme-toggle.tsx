// The light/dark switch for pages with no Settings (sign-in, setup) and Settings' Theme row: a ui-sdk Toggle with the sun and moon (theme-icon.tsx).
// The icons swap by CSS so nothing flashes; only aria-pressed waits for the page's scripts.
import { Toggle } from "@ui-sdk/react/toggle"

import { buttonVariants } from "@/components/ui/button"
import { useIsDark, useToggleTheme } from "@/components/ui/preferences"
import { ThemeIcon } from "@/components/ui/theme-icon"

function ThemeToggle() {
  const dark = useIsDark()
  const toggle = useToggleTheme()
  return (
    <Toggle
      aria-label="Dark theme"
      pressed={dark}
      onPressedChange={toggle}
      className={buttonVariants({
        variant: "ghost",
        size: "circle",
        className: "[&_svg]:size-icon",
      })}
    >
      <ThemeIcon />
    </Toggle>
  )
}

export { ThemeToggle }
