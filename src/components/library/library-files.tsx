// The Files side of Search: every image and document attached to a question, in Grok's layout, under day
// groups. Search holds the tab and name (so a switch to Chats and back keeps them); view and order live in a
// cookie. Pages load as the list's end scrolls into view. Search loads this apart, when Files opens.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { useSearch } from "@tanstack/react-router"
import {
  FileTextIcon,
  ImageOffIcon,
  LayoutGridIcon,
  ListIcon,
  SearchIcon,
  Settings2Icon,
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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { searchFill } from "@/components/ui/field-box"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleIcon } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { groupByDay } from "@/lib/chat/groups"
import {
  fileUrl,
  LIBRARY_ORDERS,
  LIBRARY_PAGE,
  LIBRARY_TABS,
  mergePage,
  oneOf,
  type LibraryItem,
  type LibraryOrder,
  type LibraryQuery,
  type LibraryTab,
} from "@/lib/chat/library-items"
import { getLibrary, indexOlderChats, NAME_MAX } from "@/lib/chat/list"
import { relativeTime } from "@/lib/chat/relative-time"
import { previewLibrary } from "@/lib/dev/worst-case"
import {
  libraryLook,
  saveLibraryLook,
  type LibraryView,
} from "@/lib/library-view"
import { cn } from "@/lib/utils"

type Query = Omit<LibraryQuery, "cursor">

const TABS: Record<
  LibraryTab,
  { label: string; empty: { title: string; body: string } }
> = {
  all: {
    label: "All",
    empty: {
      title: "No files yet",
      body: "Files you attach in a chat show up here.",
    },
  },
  images: {
    label: "Images",
    empty: {
      title: "No images yet",
      body: "Photos you attach in a chat show up here.",
    },
  },
  files: {
    label: "Documents",
    empty: {
      title: "No documents yet",
      body: "PDFs and text files you attach in a chat show up here.",
    },
  },
}

const KIND = { image: "Image", pdf: "PDF", text: "Text" } as const

const TYPING_PAUSE = 250

export default function LibraryFiles({
  tab,
  name,
  onTab,
  onName,
  focusField,
  onLeave,
}: {
  tab: LibraryTab
  name: string
  onTab: (tab: LibraryTab) => void
  onName: (name: string) => void
  /** Focus the name field, when Files opens from a key press in Chats' field. */
  focusField: boolean
  /** Called when a file's chat opens, so Search can close. */
  onLeave: () => void
}) {
  const [look, setLook] = useState(libraryLook)
  // Chats from before the index existed show up after it catches up.
  const [indexed, setIndexed] = useState(0)
  useEffect(() => {
    void indexOlderChats().then(
      (count) => {
        if (count > 0) setIndexed((had) => had + 1)
      },
      () => undefined
    )
  }, [])
  const query: Query = { tab, name, order: look.order }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-3 pt-3 pb-2">
        <NameSearch name={name} onChange={onName} focusField={focusField} />
        {/* A computer has Escape. */}
        <DialogClose glass className="pointer-fine:hidden" />
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          const picked = oneOf(LIBRARY_TABS, value)
          if (picked !== undefined) onTab(picked)
        }}
        className="min-h-0 flex-1"
      >
        <div className="flex items-center justify-between gap-2 px-3 pb-2">
          <TabsList aria-label="Show">
            {LIBRARY_TABS.map((key) => (
              <TabsTrigger key={key} value={key}>
                {TABS[key].label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="flex items-center gap-2">
            <ViewSwitch
              view={look.view}
              onView={(view) => {
                saveLibraryLook({ ...look, view })
                setLook({ ...look, view })
              }}
            />
            <Options
              order={look.order}
              onOrder={(order) => {
                saveLibraryLook({ ...look, order })
                setLook({ ...look, order })
              }}
            />
          </div>
        </div>
        <TabsContent value={tab} className="min-h-0 flex-1 overflow-y-auto">
          <div className="pb-3">
            <div className="pb-safe">
              <Results
                key={JSON.stringify(query)}
                query={query}
                indexed={indexed}
                view={look.view}
                onLeave={onLeave}
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

/** Loads the first page of a query; the caller remounts it for the next query. */
function Results({
  query,
  indexed,
  view,
  onLeave,
}: {
  query: Query
  /** Bumps when older chats finish indexing: the first page loads again, keeping what's scrolled to. */
  indexed: number
  view: LibraryView
  onLeave: () => void
}) {
  const { data } = useSearch({ from: "/_app" })
  // The caller remounts this for each query, so the first one holds; Files keeps it for its pages.
  const [fixed] = useState(query)
  const [first, setFirst] = useState<LibraryItem[] | "failed" | null>(null)
  const { tab, name, order } = query
  useEffect(() => {
    let stale = false
    getLibrary({ data: { tab, name, order } }).then(
      (items) => {
        if (!stale) setFirst(items)
      },
      (error: unknown) => {
        console.error("Couldn't load the files", error)
        if (!stale) setFirst((had) => had ?? "failed")
      }
    )
    return () => {
      stale = true
    }
  }, [tab, name, order, indexed])
  if (first === null)
    return (
      <div className="flex justify-center pt-12">
        <Spinner />
        <span className="sr-only">Loading files</span>
      </div>
    )
  if (first === "failed")
    return (
      <NothingHere title="Couldn’t load your files">
        Check your connection and try again.
      </NothingHere>
    )
  return (
    <Files
      first={previewLibrary(first, data)}
      query={fixed}
      view={view}
      more={data === undefined}
      onLeave={onLeave}
    />
  )
}

function NameSearch({
  name,
  onChange,
  focusField,
}: {
  name: string
  onChange: (name: string) => void
  focusField: boolean
}) {
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focusField) field.current?.focus()
  }, [focusField])
  const [typed, setTyped] = useState(name)
  const [sent, setSent] = useState(name)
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
        ref={field}
        aria-label="Search files"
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

function ViewSwitch({
  view,
  onView,
}: {
  view: LibraryView
  onView: (view: LibraryView) => void
}) {
  return (
    <ToggleGroup<LibraryView>
      aria-label="View"
      value={[view]}
      deselectable={false}
      onValueChange={([pressed]) => {
        if (pressed !== undefined) onView(pressed)
      }}
    >
      <ToggleGroupItem value="grid" aria-label="Grid">
        <ToggleIcon>
          <LayoutGridIcon />
        </ToggleIcon>
      </ToggleGroupItem>
      <ToggleGroupItem value="list" aria-label="List">
        <ToggleIcon>
          <ListIcon />
        </ToggleIcon>
      </ToggleGroupItem>
    </ToggleGroup>
  )
}

function Options({
  order,
  onOrder,
}: {
  order: LibraryOrder
  onOrder: (order: LibraryOrder) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button size="header" aria-label="View options" />}
      >
        <Settings2Icon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={order}
          onValueChange={(value) => {
            const picked = oneOf(LIBRARY_ORDERS, value)
            if (picked !== undefined) onOrder(picked)
          }}
        >
          <DropdownMenuLabel>Order</DropdownMenuLabel>
          <DropdownMenuRadioItem value="newest" closeOnSelect>
            Newest
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="oldest" closeOnSelect>
            Oldest
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function NothingHere({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <Empty className="mx-3 w-auto">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function Nothing({ query }: { query: Query }) {
  if (query.name !== "")
    return (
      <NothingHere title="No files found">
        No file name holds “{query.name}”.
      </NothingHere>
    )
  const { title, body } = TABS[query.tab].empty
  return <NothingHere title={title}>{body}</NothingHere>
}

function Files({
  first,
  query,
  view,
  more,
  onLeave,
}: {
  first: LibraryItem[]
  query: Query
  view: LibraryView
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
    setItems((had) => mergePage(first, had, query.order))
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
  const byDay = groupByDay(items, (item) => item.at, now)
  const groups = query.order === "oldest" ? byDay.toReversed() : byDay
  const images = groups
    .flatMap((group) => group.items)
    .filter((item) => item.kind === "image")
  const at = images.findIndex((item) => item.seq === viewing)
  const open = (item: LibraryItem) =>
    item.kind === "image" ? setViewing(item.seq) : setReading(item)
  return (
    <>
      {groups.map((group) => (
        <section key={group.label} aria-label={group.label} className="pb-3">
          <h2 className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground">
            {group.label}
          </h2>
          {view === "grid" ? (
            <ul className="grid grid-cols-3 gap-2 px-3 sm:grid-cols-4 md:grid-cols-5">
              {group.items.map((item) => (
                <li key={item.seq} className="group/file relative">
                  <Tile item={item} onOpen={() => open(item)} />
                  <FileActions
                    item={item}
                    variant="overlay"
                    onLeave={onLeave}
                    className="absolute end-1.5 top-1.5"
                  />
                </li>
              ))}
            </ul>
          ) : (
            <ul className="flex flex-col gap-px">
              {group.items.map((item) => (
                <li key={item.seq} className="flex items-center gap-1">
                  <Row item={item} now={now} onOpen={() => open(item)} />
                  <FileActions
                    item={item}
                    className="me-1.5"
                    onLeave={onLeave}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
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

function Tile({ item, onOpen }: { item: LibraryItem; onOpen: () => void }) {
  const [broken, setBroken] = useState(false)
  const image = item.kind === "image" && !broken
  return (
    <Button variant="tile" size="none" onClick={onOpen}>
      {image ? (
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
      ) : (
        <>
          <span className="text-muted-foreground">
            {item.kind === "image" ? (
              <ImageOffIcon aria-hidden />
            ) : (
              <FileTextIcon aria-hidden />
            )}
          </span>
          <span className="line-clamp-2 w-full text-xs font-medium break-all">
            {item.name}
          </span>
          <span className="text-xs text-muted-foreground">
            {KIND[item.kind]}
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
  const [broken, setBroken] = useState(false)
  return (
    <Button
      variant="file"
      size="none"
      className="min-w-0 flex-1"
      onClick={onOpen}
    >
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted text-muted-foreground [&_svg]:size-5">
        {item.kind === "image" && !broken ? (
          <img
            src={fileUrl(item)}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setBroken(true)}
            className="size-full object-cover"
          />
        ) : item.kind === "image" ? (
          <ImageOffIcon aria-hidden />
        ) : (
          <FileTextIcon aria-hidden />
        )}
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
