// A reply's table, Streamdown's `table` override (reply.tsx), with Copy (tab-separated) and Save as CSV, both read at the press.
import { useRef, type ComponentProps } from "react"
import { DownloadIcon } from "lucide-react"
import {
  extractTableDataFromElement,
  tableDataToCSV,
  tableDataToTSV,
} from "streamdown"

import { CopyAction, MessageAction } from "@/components/chat/message-action"
import { MessageToolbar } from "@/components/ui/message-toolbar"

export function Table({
  node: _node,
  ...props
}: ComponentProps<"table"> & {
  node?: unknown
}) {
  const table = useRef<HTMLTableElement>(null)
  const data = () =>
    table.current
      ? extractTableDataFromElement(table.current)
      : { headers: [], rows: [] }
  const save = () => {
    const url = URL.createObjectURL(
      new Blob([tableDataToCSV(data())], { type: "text/csv;charset=utf-8" })
    )
    const link = document.createElement("a")
    link.href = url
    link.download = "table.csv"
    link.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div data-streamdown="table-wrapper" className="group/table relative">
      <div className="absolute end-1.5 top-2.5 z-10 opacity-0 transition-opacity duration-fast ease-standard group-hover/table:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
        <MessageToolbar aria-label="Table actions" className="h-6">
          <CopyAction
            text={() => tableDataToTSV(data())}
            label="Copy table"
            size="edit"
            glyph="size-4"
          />
          <MessageAction label="Save as CSV" size="edit" onClick={save}>
            <DownloadIcon aria-hidden className="size-4" />
          </MessageAction>
        </MessageToolbar>
      </div>
      <div data-slot="table-scroll" className="scroll-fade-x">
        <table ref={table} data-streamdown="table" {...props} />
      </div>
    </div>
  )
}
