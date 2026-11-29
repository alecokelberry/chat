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

type ActionSize = ComponentProps<typeof Button>["size"]
import { MessageToolbarButton } from "@/components/ui/message-toolbar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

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
        navigator.clipboard
          .writeText(typeof text === "function" ? text() : text)
          .then(
            () => setCopied(true),
            () => undefined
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
