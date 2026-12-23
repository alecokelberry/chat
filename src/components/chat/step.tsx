// One thing the model did on its way to a reply (thinking, web search): a Trace line that opens on press, with a spinner, shimmer and seconds while it runs.
// The closed panel stays in the page hidden until found, so the browser's Find reaches it.
import { useState, type ReactNode } from "react"

import { useSeconds } from "@/lib/use-seconds"
import { Spinner } from "@/components/ui/spinner"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"

export function Step({
  icon,
  label,
  running,
  children,
}: {
  icon: ReactNode
  label: string
  running: boolean
  children: ReactNode
}) {
  const [ranHere, setRanHere] = useState(running)
  if (running && !ranHere) setRanHere(true)
  return (
    <TraceCollapsible>
      <span role="status" className="sr-only">
        {ranHere && !running && label}
      </span>
      <TraceCollapsibleTrigger>
        <TraceLine status={running ? "running" : undefined}>
          <TraceIcon>{running ? <Spinner /> : icon}</TraceIcon>
          <TraceTitle>{label}</TraceTitle>
          {running && <Seconds />}
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent hiddenUntilFound>
        <div className="text-sm wrap-break-word whitespace-pre-wrap">
          {children}
        </div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}

function Seconds() {
  const seconds = useSeconds()
  if (seconds === 0) return null
  return <TraceDescription aria-hidden>{seconds}s</TraceDescription>
}
