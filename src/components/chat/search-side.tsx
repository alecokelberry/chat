// Search's Chats | Files switch (a ui-sdk segmented control) above the search field; Files loads (the old Library) when the pointer nears it.
// FilesBoundary catches Files' chunk failing to load (a tab left open across a deploy) and says so in the panel instead of replacing the app.
import { Component, type ReactNode } from "react"

import { cn } from "@/lib/utils"
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control"

export type Side = "chats" | "files"

export function SideSwitch({
  side,
  onSide,
  className,
}: {
  side: Side
  onSide: (side: Side) => void
  className?: string
}) {
  return (
    <div className={cn("px-3 pt-3 pb-1", className)}>
      <SegmentedControl
        aria-label="Search in"
        value={side}
        onValueChange={(value) => {
          if (value === "chats" || value === "files") onSide(value)
        }}
      >
        <SegmentedControlItem value="chats">Chats</SegmentedControlItem>
        <SegmentedControlItem
          value="files"
          onPointerEnter={() =>
            void import("@/components/library/library-files")
          }
        >
          Files
        </SegmentedControlItem>
      </SegmentedControl>
    </div>
  )
}

export class FilesBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error("Couldn't load Files", error)
  }

  render() {
    if (this.state.failed)
      return (
        <p className="px-6 pt-12 text-center text-sm text-muted-foreground">
          Couldn’t load your files. Close Search and try again.
        </p>
      )
    return this.props.children
  }
}
