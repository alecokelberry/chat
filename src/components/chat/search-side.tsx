// Search's Chats | Files switch, a ui-sdk tab list under the search field; Files loads (the old Library) when the pointer nears it.
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type Side = "chats" | "files"

export function SideSwitch({
  side,
  onSide,
}: {
  side: Side
  onSide: (side: Side) => void
}) {
  return (
    <div className="px-3 pb-2">
      <Tabs
        value={side}
        onValueChange={(value) => {
          if (value === "chats" || value === "files") onSide(value)
        }}
      >
        <TabsList aria-label="Search in">
          <TabsTrigger value="chats">Chats</TabsTrigger>
          <TabsTrigger
            value="files"
            onPointerEnter={() =>
              void import("@/components/library/library-files")
            }
          >
            Files
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  )
}
