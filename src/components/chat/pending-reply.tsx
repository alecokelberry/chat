// The waiting line from sending until the reply's first word: a spinner, a shimmering "Thinking" and the seconds so far, as a Trace line.
import { Spinner } from "@/components/ui/spinner"
import {
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { useSeconds } from "@/lib/use-seconds"

export function PendingReply() {
  const seconds = useSeconds()
  return (
    <TraceLine role="status" status="running" className="min-h-6">
      <TraceIcon>
        <Spinner />
      </TraceIcon>
      <TraceTitle>Thinking</TraceTitle>
      {seconds > 0 && <TraceDescription>{seconds}s</TraceDescription>}
    </TraceLine>
  )
}
