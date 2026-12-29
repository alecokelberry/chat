// Files, opened alone from the sidebar's Files row: every image and document attached to a question, newest first, images as a grid
// under "Images" and documents as a list under "Documents". The Files dialog (files-dialog.tsx) holds the tab and name.
// Pages load as the list's end scrolls into view. The dialog loads this apart, when Files opens.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { useSearch } from "@tanstack/react-router"
import {
  FileTextIcon,
  ImageOffIcon,
  ListFilterIcon,
  SearchIcon,
} from "lucide-react"

import { useChatList } from "@/components/chat/chat-list"
import {
  DocumentReader,
  FileActions,
  LibraryViewer,
} from "@/components/library/library-viewer"
import { Button } from "@/components/ui/button"
import { AttachmentName } from "@/components/ui/attachment"
import { DialogClose } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { searchFill } from "@/components/ui/field-box"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  fileUrl,
  LIBRARY_PAGE,
  LIBRARY_TABS,
  mergePage,
  oneOf,
  type LibraryItem,
  type LibraryQuery,
  type LibraryTab,
} from "@/lib/chat/library-items"
import { getLibrary, indexOlderChats, NAME_MAX } from "@/lib/chat/list"
import { relativeTime } from "@/lib/chat/relative-time"
import { previewLibrary } from "@/lib/dev/worst-case"
import { usePhone } from "@/lib/media"
import { cn } from "@/lib/utils"

type Query = Omit<LibraryQuery, "cursor">

/** Whether older chats are still being indexed for Files. */
type Catching = "busy" | "done" | "failed"

const TABS: Record<LibraryTab, { label: string; empty: string }> = {
  all: { label: "All", empty: "Files you attach in a chat show up here." },
  images: {
    label: "Images",
    empty: "Photos you attach in a chat show up here.",
  },
  files: {
    label: "Documents",
    empty: "PDFs and text files you attach in a chat show up here.",
  },
}

const KIND = { image: "Image", pdf: "PDF", text: "Text" } as const

const TYPING_PAUSE = 250

export default function LibraryFiles({
  tab,
  name,
  onTab,
  onName,
  onLeave,
}: {
  tab: LibraryTab
  name: string
  onTab: (tab: LibraryTab) => void
  onName: (name: string) => void
  /** Called when a file's chat opens, so Search can close. */
  onLeave: () => void
}) {
  // With no file at all the tools have nothing to work on, so only the sentence shows.
  const [empty, setEmpty] = useState(false)
  // Chats from before the index existed show up after it catches up; until then (or if it can't) an empty list proves nothing.
  const [indexed, setIndexed] = useState(0)
  const [catching, setCatching] = useState<Catching>("busy")
  useEffect(() => {
    void indexOlderChats().then(
      (count) => {
        if (count > 0) setIndexed((had) => had + 1)
        setCatching("done")
      },
      () => setCatching("failed")
    )
  }, [])
  const bare = empty && catching === "done"
  const query: Query = { tab, name }
  const phone = usePhone() === true
  // A phone's Search button opens the name field under the title; a name already typed keeps it there.
  const [searching, setSearching] = useState(name !== "")
  const [tapped, setTapped] = useState(false)
  const pickTab = (value: string | null) => {
    const picked = oneOf(LIBRARY_TABS, value)
    if (picked !== undefined) onTab(picked)
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {phone ? (
        <>
          <div className="flex items-center justify-end gap-2 px-3 pt-3">
            {!bare && (
              <>
                <Button
                  variant="glass"
                  size="glass"
                  aria-label="Search"
                  aria-pressed={searching}
                  onClick={() => {
                    // Closing the field also drops its text, so the list never stays filtered by a name that can't be seen.
                    if (searching) onName("")
                    setSearching(!searching)
                    setTapped(true)
                  }}
                >
                  <SearchIcon aria-hidden />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="glass"
                        size="glass"
                        aria-label="Filter"
                      />
                    }
                  >
                    <ListFilterIcon aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuRadioGroup value={tab} onValueChange={pickTab}>
                      {LIBRARY_TABS.map((key) => (
                        <DropdownMenuRadioItem
                          key={key}
                          value={key}
                          closeOnSelect
                        >
                          {TABS[key].label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
          <p
            aria-hidden
            className="px-3 pt-2 pb-3 text-3xl font-medium"
            data-slot="files-title"
          >
            Files
          </p>
          {!bare && searching && (
            <div className="flex px-3 pb-2">
              <NameSearch name={name} onChange={onName} focus={tapped} />
            </div>
          )}
        </>
      ) : (
        <div className="flex items-center gap-2 px-3 pt-3 pb-2">
          {!bare && <NameSearch name={name} onChange={onName} />}
          {/* A computer has Escape. */}
          <DialogClose glass className="ms-auto pointer-fine:hidden" />
        </div>
      )}
      {phone ? (
        // The filter menu picks the tab, so there is no list of tabs and no panel to name.
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="pb-3">
            <div className="pb-safe">
              <Results
                key={JSON.stringify(query)}
                query={query}
                indexed={indexed}
                catching={catching}
                onBare={setEmpty}
                onLeave={onLeave}
              />
            </div>
          </div>
        </div>
      ) : (
        <Tabs value={tab} onValueChange={pickTab} className="min-h-0 flex-1">
          {!bare && (
            <div className="px-3 pb-2">
              <TabsList aria-label="Show">
                {LIBRARY_TABS.map((key) => (
                  <TabsTrigger key={key} value={key}>
                    {TABS[key].label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          )}
          <TabsContent value={tab} className="min-h-0 flex-1 overflow-y-auto">
            <div className="pb-3">
              <div className="pb-safe">
                <Results
                  key={JSON.stringify(query)}
                  query={query}
                  indexed={indexed}
                  catching={catching}
                  onBare={setEmpty}
                  onLeave={onLeave}
                />
              </div>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

/** Loads the first page of a query; the caller remounts it for the next query. */
function Results({
  query,
  indexed,
  catching,
  onBare,
  onLeave,
}: {
  query: Query
  /** Bumps when older chats finish indexing: the first page loads again, keeping what's scrolled to. */
  indexed: number
  catching: Catching
  /** Tells Files whether there is no file at all (the All tab, no name typed, an empty first page). */
  onBare: (bare: boolean) => void
  onLeave: () => void
}) {
  const { data } = useSearch({ from: "/_app" })
  // The caller remounts this for each query, so the first one holds; Files keeps it for its pages.
  const [fixed] = useState(query)
  const [first, setFirst] = useState<LibraryItem[] | "failed" | null>(null)
  const { tab, name } = query
  useEffect(() => {
    let stale = false
    getLibrary({ data: { tab, name } }).then(
      (items) => {
        if (stale) return
        setFirst(items)
        if (tab === "all" && name === "")
          onBare(previewLibrary(items, data).length === 0)
      },
      (error: unknown) => {
        console.error("Couldn't load the files", error)
        if (!stale) setFirst((had) => had ?? "failed")
      }
    )
    return () => {
      stale = true
    }
  }, [tab, name, indexed, onBare, data])
  if (first === null || (first.length === 0 && catching === "busy"))
    return (
      <div className="flex justify-center pt-12">
        <Spinner />
        <span className="sr-only">Loading files</span>
      </div>
    )
  if (
    first === "failed" ||
    (first.length === 0 && name === "" && catching === "failed")
  )
    return (
      <NothingHere>
        Couldn’t load your files. Check your connection and try again.
      </NothingHere>
    )
  return (
    <Files
      first={previewLibrary(first, data)}
      query={fixed}
      more={data === undefined}
      onLeave={onLeave}
    />
  )
}

function NameSearch({
  name,
  onChange,
  focus = false,
}: {
  name: string
  onChange: (name: string) => void
  /** Takes focus as it appears: only after the person tapped Search, since a field focused on its own would raise the keyboard. */
  focus?: boolean
}) {
  const [typed, setTyped] = useState(name)
  const [sent, setSent] = useState(name)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focus) field.current?.focus()
  }, [focus])
  if (name !== sent) {
    setSent(name)
    setTyped(name)
  }
  useEffect(() => {
    if (typed === sent) return
    const timer = setTimeout(() => {
      setSent(typed)
      onChange(typed)
    }, TYPING_PAUSE)
    return () => clearTimeout(timer)
  }, [typed, sent, onChange])
  return (
    <div className={cn(searchFill, "min-w-0 flex-1 px-3")}>
      <SearchIcon aria-hidden />
      <Input
        type="search"
        aria-label="Search files"
        ref={field}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Search…"
        maxLength={NAME_MAX}
        value={typed}
        onChange={(event) => setTyped(event.currentTarget.value)}
      />
    </div>
  )
}

function NothingHere({ children }: { children: ReactNode }) {
  return (
    <p className="px-6 py-12 text-center text-sm text-balance text-muted-foreground">
      {children}
    </p>
  )
}

function Nothing({ query }: { query: Query }) {
  if (query.name !== "")
    return <NothingHere>No file name holds “{query.name}”.</NothingHere>
  return <NothingHere>{TABS[query.tab].empty}</NothingHere>
}

function Files({
  first,
  query,
  more,
  onLeave,
}: {
  first: LibraryItem[]
  query: Query
  more: boolean
  onLeave: () => void
}) {
  const { chats } = useChatList()
  const [loadedItems, setItems] = useState(first)
  const [done, setDone] = useState(!more || first.length < LIBRARY_PAGE)
  // A refreshed first page lands over what's loaded, so scrolling doesn't snap back to 60.
  const [lastFirst, setLastFirst] = useState(first)
  if (first !== lastFirst) {
    setLastFirst(first)
    setItems((had) => mergePage(first, had))
    setDone(!more || first.length < LIBRARY_PAGE)
  }
  // One failed page stops the list from asking again until Try again.
  const [failed, setFailed] = useState(false)
  const [viewing, setViewing] = useState<number | null>(null)
  const [reading, setReading] = useState<LibraryItem | null>(null)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const sentinel = end.current
    const last = loadedItems.at(-1)
    if (done || failed || sentinel === null || last === undefined) return
    let loading = false
    let stale = false
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting !== true || loading) return
      loading = true
      getLibrary({
        data: { ...query, cursor: { at: last.at, seq: last.seq } },
      }).then(
        (page) => {
          if (stale) return
          setItems((had) => [...had, ...page])
          if (page.length < LIBRARY_PAGE) setDone(true)
        },
        (error: unknown) => {
          console.error("Couldn't load more of the Library", error)
          if (!stale) setFailed(true)
        }
      )
    })
    observer.observe(sentinel)
    return () => {
      stale = true
      observer.disconnect()
    }
  }, [loadedItems, done, failed, query])
  const listed = new Set(chats.map((chat) => chat.id))
  const items = loadedItems.filter((item) => listed.has(item.chatId))
  if (items.length === 0 && done) return <Nothing query={query} />
  const now = Date.now()
  const images = items.filter((item) => item.kind === "image")
  const documents = items.filter((item) => item.kind !== "image")
  const at = images.findIndex((item) => item.seq === viewing)
  const open = (item: LibraryItem) =>
    item.kind === "image" ? setViewing(item.seq) : setReading(item)
  return (
    <>
      <ImageGrid images={images} onOpen={open} onLeave={onLeave} />
      <DocumentList
        documents={documents}
        now={now}
        onOpen={open}
        onLeave={onLeave}
      />
      {failed && (
        <div className="flex items-center justify-center gap-3 px-3 py-4 text-sm text-muted-foreground">
          Couldn’t load more files
          <Button variant="outline" onClick={() => setFailed(false)}>
            Try again
          </Button>
        </div>
      )}
      {!done && <div ref={end} className="h-px" />}
      <LibraryViewer
        images={images}
        at={at === -1 ? null : at}
        onAt={(next) => setViewing(images[next]?.seq ?? null)}
        onClose={() => setViewing(null)}
        onLeave={onLeave}
      />
      <DocumentReader
        item={reading}
        onClose={() => setReading(null)}
        onLeave={onLeave}
      />
    </>
  )
}

function ImageGrid({
  images,
  onOpen,
  onLeave,
}: {
  images: LibraryItem[]
  onOpen: (item: LibraryItem) => void
  onLeave: () => void
}) {
  if (images.length === 0) return null
  return (
    <section aria-label="Images" className="pb-3">
      <h2 className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
        Images
      </h2>
      <ul className="grid grid-cols-3 gap-2 px-3 sm:grid-cols-4 md:grid-cols-5">
        {images.map((item) => (
          <li key={item.seq} className="group/file relative">
            <Tile item={item} onOpen={() => onOpen(item)} />
            <FileActions
              item={item}
              variant="overlay"
              onLeave={onLeave}
              className="absolute end-1.5 top-1.5"
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function DocumentList({
  documents,
  now,
  onOpen,
  onLeave,
}: {
  documents: LibraryItem[]
  now: number
  onOpen: (item: LibraryItem) => void
  onLeave: () => void
}) {
  if (documents.length === 0) return null
  return (
    <section aria-label="Documents" className="pb-3">
      <h2 className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
        Documents
      </h2>
      <ul className="flex flex-col gap-px">
        {documents.map((item) => (
          <li key={item.seq} className="flex items-center gap-1">
            <Row item={item} now={now} onOpen={() => onOpen(item)} />
            <FileActions item={item} className="me-1.5" onLeave={onLeave} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Tile({ item, onOpen }: { item: LibraryItem; onOpen: () => void }) {
  const [broken, setBroken] = useState(false)
  return (
    <Button variant="tile" size="none" onClick={onOpen}>
      {broken ? (
        <>
          <span className="text-muted-foreground">
            <ImageOffIcon aria-hidden />
          </span>
          <span className="line-clamp-2 w-full text-xs font-medium break-all">
            {item.name}
          </span>
          <span className="text-xs text-muted-foreground">
            {KIND[item.kind]}
          </span>
        </>
      ) : (
        <>
          <img
            src={fileUrl(item)}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setBroken(true)}
          />
          <span className="sr-only">
            {item.name}, {KIND[item.kind]}
          </span>
        </>
      )}
    </Button>
  )
}

function Row({
  item,
  now,
  onOpen,
}: {
  item: LibraryItem
  now: number
  onOpen: () => void
}) {
  return (
    <Button
      variant="file"
      size="none"
      className="min-w-0 flex-1"
      onClick={onOpen}
    >
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-muted-foreground [&_svg]:size-5">
        <FileTextIcon aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <AttachmentName name={item.name} />
        <span className="text-xs text-muted-foreground">{KIND[item.kind]}</span>
      </span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {relativeTime(item.at, now)}
      </span>
    </Button>
  )
}
