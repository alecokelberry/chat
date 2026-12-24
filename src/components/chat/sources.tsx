// A reply's sources: one "N sources" button opening a DropdownMenu grouped by query searched or page read, as links with rel="noopener noreferrer".
// No site icons: loading them would tell each site what the chat read, and the CSP blocks them (src/start.ts).
import { GlobeIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { SourceGroup } from "@/lib/chat/searches"

export function Sources({
  groups,
  count,
}: {
  groups: SourceGroup[]
  count: number
}) {
  if (count === 0) return null
  const label = `${count} ${count === 1 ? "source" : "sources"}`
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="sm" className="self-start" />}
      >
        <GlobeIcon data-icon="inline-start" aria-hidden />
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {groups.map((group, i) => (
          <DropdownMenuGroup key={i}>
            <DropdownMenuLabel className="wrap-anywhere">
              <span className="line-clamp-2" title={group.label}>
                {group.label}
              </span>
            </DropdownMenuLabel>
            {group.sources.map((source) => (
              <DropdownMenuItem
                key={source.site}
                render={
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${source.title}, ${source.site}`}
                  />
                }
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{source.title}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {source.site}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
