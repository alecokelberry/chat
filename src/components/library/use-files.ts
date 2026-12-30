// Files' state for the shell: a computer's dialog (its controller and open state) or a phone's screen, whichever the width asks for, and the seed an old /library link carries.
import { useEffect, useState } from "react"
import { useNavigate, useSearch } from "@tanstack/react-router"

import {
  createFilesController,
  preloadFiles,
} from "@/components/library/files-dialog"
import type { FilesSeed } from "@/lib/chat/library-items"
import { whenIdle } from "@/lib/idle"

export function useFiles(phone: boolean | null) {
  const navigate = useNavigate()
  const [files] = useState(createFilesController)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [screen, setScreen] = useState(false)
  // A phone turned sideways passes the computer breakpoint, which hides the screen without telling it.
  if (phone === false && screen) setScreen(false)
  // A /library link arrives as ?find=files&tab=&q=: open Files with them, then clear the address.
  const { find, tab, q } = useSearch({ from: "/_app" })
  const [seed, setSeed] = useState<FilesSeed>()
  useEffect(() => {
    if (find !== "files" || phone === null) return
    // oxlint-disable-next-line react/set-state-in-effect -- the link is read once, then leaves the address
    setSeed({ tab, q })
    if (phone) setScreen(true)
    else void files.open()
    void navigate({
      to: ".",
      search: (prev) => ({ data: prev.data }),
      replace: true,
    })
  }, [find, tab, q, phone, files, navigate])
  useEffect(() => {
    if (phone === true) return whenIdle(preloadFiles)
  }, [phone])
  return {
    files,
    filesOpen: phone === true ? screen : dialogOpen,
    screen,
    setScreen,
    seed,
    setSeed,
    setDialogOpen,
  }
}
