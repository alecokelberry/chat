// The icon row under a reply: Copy, Retry (last reply only), then who answered and how long it took.
import { RefreshCwIcon } from "lucide-react"

import { CopyAction, MessageAction } from "@/components/chat/message-action"
import { MessageToolbar } from "@/components/ui/message-toolbar"

export function ReplyActions({
  text,
  latest,
  answeredBy,
  onRetry,
}: {
  text: string
  latest: boolean
  answeredBy?: string
  onRetry?: () => void
}) {
  return (
    <MessageToolbar
      aria-label="Reply actions"
      reveal={latest ? "always" : "hover"}
    >
      {text !== "" && <CopyAction text={text} label="Copy reply" />}
      {onRetry && (
        <MessageAction
          label="Retry"
          onClick={onRetry}
          confirm="Replaces this reply with a new one from the model"
        >
          <RefreshCwIcon aria-hidden />
        </MessageAction>
      )}
      {answeredBy !== undefined && (
        <span className="ms-1.5 text-xs text-muted-foreground tabular-nums">
          {answeredBy}
        </span>
      )}
    </MessageToolbar>
  )
}
