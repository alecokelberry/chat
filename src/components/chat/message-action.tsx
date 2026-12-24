// The icon buttons of a message's toolbar, each named by its tooltip. CopyAction swaps its icon for a check for a moment.
import {
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react"
import { CheckIcon, CopyIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

import { MessageToolbarButton } from "@/components/ui/message-toolbar"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

type ActionSize = ComponentProps<typeof Button>["size"]

/** Copies `text`; a failure shows a toast, so both Copy buttons (the icon and the long-press menu) report it alike. Resolves to whether it copied. */
export function copyText(text: string) {
  return navigator.clipboard.writeText(text).then(
    () => true,
    () => {
      toast.error("Couldn't copy")
      return false
    }
  )
}

export function MessageAction({
  ref,
  label,
  onClick,
  disabled,
  confirm,
  size = "action",
  children,
}: {
  ref?: Ref<HTMLButtonElement>
  label: string
  onClick: () => void
  disabled?: boolean
  confirm?: string
  size?: ActionSize
  children: ReactNode
}) {
  return (
    <Tooltip type="label">
      <TooltipTrigger
        render={
          <MessageToolbarButton
            ref={ref}
            onClick={onClick}
            disabled={disabled}
            // Stays focusable so its tooltip reaches keyboards (ui-sdk Tooltip docs, Disabled buttons).
            focusableWhenDisabled
            data-agent-confirm={confirm}
            render={<Button variant="ghost" size={size} />}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}

export function CopyAction({
  text,
  label,
  size,
  glyph,
}: {
  size?: ActionSize
  glyph?: string
  text: string | (() => string)
  label: string
}) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])

  return (
    <MessageAction
      label={copied ? "Copied" : label}
      size={size}
      onClick={() => {
        void copyText(typeof text === "function" ? text() : text).then(
          (ok) => ok && setCopied(true)
        )
      }}
    >
      <span className="grid *:col-start-1 *:row-start-1 *:transition-swap">
        <CopyIcon
          aria-hidden
          className={cn(glyph, copied && "scale-50 opacity-0")}
        />
        <CheckIcon
          aria-hidden
          className={cn(glyph, !copied && "scale-50 opacity-0")}
        />
      </span>
    </MessageAction>
  )
}
