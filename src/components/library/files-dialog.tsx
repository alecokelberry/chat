// Files on its own. A computer's sidebar "Files" row opens it in the same dialog shell Search uses; a phone's Files tab shows it as a screen in the shell (FilesScreen), above the page and under the one tab bar, so switching tabs moves nothing.
// Files (library-files.tsx) loads when the pointer nears the row or the dialog first opens; the tab and name start fresh each open, or from a /library link's seed.
// On a phone the tab bar sits under the screen too (a second one, in the sheet, since the page's is inert behind it): Chat closes Files.
// FilesBoundary catches that chunk failing to load (a tab left open across a deploy) and says so in the dialog instead of replacing the app.
import { Component, lazy, Suspense, useState, type ReactNode } from "react"

import {
  createDialogController,
  Dialog,
  DialogContent,
  DialogTitle,
  type DialogController,
} from "@/components/ui/dialog"
import type { FilesSeed, LibraryTab } from "@/lib/chat/library-items"
import { useBackCloses } from "@/lib/back-closes"
import { useTouch } from "@/lib/media"

export const createFilesController = (): DialogController =>
  createDialogController()

const loadFiles = () => import("@/components/library/library-files")
const LibraryFiles = lazy(loadFiles)

/** Starts loading Files; the row calls it when the pointer nears. */
export const preloadFiles = () => void loadFiles()

class FilesBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error("Couldn't load Files", error)
  }

  render() {
    if (this.state.failed)
      return (
        <p className="px-6 pt-12 text-center text-sm text-muted-foreground">
          Couldn’t load your files. Close Files and try again.
        </p>
      )
    return this.props.children
  }
}

export function FilesDialog({
  controller,
  onOpenChange,
  seed,
  onSeedUsed,
  hidden = false,
}: {
  controller: DialogController
  onOpenChange: (open: boolean) => void
  /** Opens with this tab and name, as a /library link asks. */
  seed?: FilesSeed
  onSeedUsed?: () => void
  /** A phone shows Files as a screen (FilesScreen) instead. */
  hidden?: boolean
}) {
  // On touch the dialog itself takes focus, never Search files: ui-sdk guesses touch from the last press, and after iOS's keyboard Done button it guessed wrong and the keyboard rose (#648).
  const touch = useTouch()
  const [shown, setShown] = useState(false)
  // Each open starts fresh.
  const [opens, setOpens] = useState(0)
  useBackCloses(shown, () => controller.close())
  if (hidden) return null
  return (
    <Dialog
      controller={controller}
      onOpenChange={(open) => {
        setShown(open)
        onOpenChange(open)
        if (open) setOpens((count) => count + 1)
      }}
      onOpenChangeComplete={(open) => {
        if (!open) onSeedUsed?.()
      }}
    >
      <DialogContent
        wide
        screen
        initialFocus={touch === true ? "content" : "auto"}
      >
        <DialogTitle className="sr-only">Files</DialogTitle>
        {shown && (
          <FilesBody
            key={`${opens}:${seed === undefined}`}
            seed={seed}
            close={() => controller.close()}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function FilesBody({ seed, close }: { seed?: FilesSeed; close: () => void }) {
  const [tab, setTab] = useState<LibraryTab>(seed?.tab ?? "all")
  const [name, setName] = useState(seed?.q ?? "")
  return (
    <FilesBoundary>
      <Suspense fallback={null}>
        <LibraryFiles
          tab={tab}
          name={name}
          onTab={setTab}
          onName={setName}
          onLeave={close}
        />
      </Suspense>
    </FilesBoundary>
  )
}

/** A phone's Files: a screen over the page inside the shell, mounted only while open (so each open starts fresh), with Back closing it. The page under it is inert; the one tab bar stays below. */
export function FilesScreen({
  open,
  seed,
  close,
}: {
  open: boolean
  seed?: FilesSeed
  close: () => void
}) {
  return open ? <Screen seed={seed} close={close} /> : null
}

function Screen({ seed, close }: { seed?: FilesSeed; close: () => void }) {
  useBackCloses(true, close)
  return (
    <section
      aria-label="Files"
      className="absolute inset-0 z-20 flex flex-col bg-background pt-safe px-safe"
    >
      <FilesBody seed={seed} close={close} />
    </section>
  )
}
