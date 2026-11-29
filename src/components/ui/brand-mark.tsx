// The app's mark: the chat icon's round speech bubble, the same glyph as the
// favicon and Home Screen icon (public/icon.svg). Decorative (the name sits
// beside it), so it's hidden from screen readers; the caller sizes it with
// `size-*`. Alone (the sign-in page) it's in full ink; among the sidebar's
// icons (`tone="icon"`) it takes their gray, so it doesn't outshine them.
import { ChatIcon } from "@/components/ui/chat-icons"
import { cn } from "@/lib/utils"

function BrandMark({
  className,
  tone = "ink",
}: {
  className?: string
  tone?: "ink" | "icon"
}) {
  return (
    <ChatIcon
      aria-hidden
      className={cn(
        "shrink-0",
        tone === "icon" ? "text-sidebar-icon" : "text-foreground",
        className
      )}
    />
  )
}

export { BrandMark }
