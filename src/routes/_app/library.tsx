// The Library: every image and document attached to a question, in Grok's layout, under the sidebar's day
// groups. Tab and search live in the address (?tab=&q=); view and order in a cookie. Pages load as the list's
// end scrolls into view.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
  useHydrated,
  useSearch,
} from "@tanstack/react-router"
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Page } from "@/components/page"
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
import { pageTitle } from "@/lib/utils"

type LibrarySearch = { tab?: LibraryTab; q?: string }

type Query = Omit<LibraryQuery, "cursor">

const oneOf = <T extends string>(values: readonly T[], value: unknown) =>
  values.find((known) => known === value)

export const Route = createFileRoute("/_app/library")({
  head: () => ({ meta: [{ title: pageTitle("Library") }] }),
  validateSearch: (search: Record<string, unknown>): LibrarySearch => ({
    tab: oneOf(LIBRARY_TABS.slice(1), search.tab),
    q:
      typeof search.q === "string" && search.q !== ""
        ? search.q.slice(0, NAME_MAX)
        : undefined,
  }),
  loaderDeps: ({ search }) => ({
    tab: search.tab ?? "all",
    name: search.q ?? "",
  }),
  loader: async ({ deps }) => {
    const query: Query = { ...deps, order: libraryLook().order }
    return { query, items: await getLibrary({ data: query }) }
  },
  component: Library,
})

const TABS: Record<
  LibraryTab,
  { label: string; empty: { title: string; body: string } }
> = {
  all: {
    label: "All",
    empty: {
      title: "Your library is empty",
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
    label: "Files",
    empty: {
      title: "No files yet",
      body: "PDFs and text files you attach in a chat show up here.",
    },
  },
}

const KIND = { image: "Image", pdf: "PDF", text: "Text" } as const

const TYPING_PAUSE = 250

function Library() {
  const { data } = useSearch({ from: "/_app" })
  const { query, items } = Route.useLoaderData()
  const [view, setView] = useState(() => libraryLook().view)
  // The pressed tab at once, as ui-sdk asks; its link then loads the list,
  // and Back or a link from elsewhere brings the address's tab back.
  const [tab, setTab] = useState(query.tab)
  const [shownTab, setShownTab] = useState(query.tab)
  if (query.tab !== shownTab) {
    setShownTab(query.tab)
    setTab(query.tab)
  }
  const shown = useMemo(() => previewLibrary(items, data), [items, data])
  const navigate = useNavigate({ from: Route.fullPath })
  const router = useRouter()
  useEffect(() => {
    void indexOlderChats().then(
      (indexed) => {
        if (indexed > 0) void router.invalidate()
      },
      () => undefined
    )
  }, [router])
  return (
    <Page className="min-h-0 flex-1 overflow-y-auto">
      <div className="px-3 pb-safe md:px-6">
        <div className="mx-auto w-full max-w-composer pt-2 md:pt-12">
          <h1 className="px-3 pb-4 text-2xl font-medium">Library</h1>
          <Tabs
            value={tab}
            onValueChange={(value) => {
              const picked = oneOf(LIBRARY_TABS, value)
              if (picked !== undefined) setTab(picked)
            }}
          >
            <div className="flex flex-col gap-3 px-3 pb-3 md:flex-row md:items-center md:justify-between">
              <TabsList aria-label="Show">
                {LIBRARY_TABS.map((tab) => (
                  <TabsTrigger
                    key={tab}
                    value={tab}
                    render={
                      <Link
                        from={Route.fullPath}
                        search={(prev) => ({
                          ...prev,
                          tab: tab === "all" ? undefined : tab,
                        })}
                      />
                    }
                  >
                    {TABS[tab].label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <div className="flex items-center justify-end gap-2">
                <NameSearch
                  name={query.name}
                  onChange={(name) =>
                    void navigate({
                      search: (prev) => ({ ...prev, q: name || undefined }),
                      replace: true,
                    })
                  }
                />
                <ViewSwitch
                  view={view}
                  onView={(picked) => {
                    saveLibraryLook({ view: picked, order: query.order })
                    setView(picked)
                  }}
                />
                <Options
                  order={query.order}
                  onOrder={(order) => {
                    saveLibraryLook({ view, order })
                    void router.invalidate()
                  }}
                />
              </div>
            </div>
            <TabsContent value={tab}>
              <Files
                key={JSON.stringify(query)}
                first={shown}
                query={query}
                view={view}
                more={data === undefined}
              />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </Page>
  )
}

function NameSearch({
  name,
  onChange,
}: {
  name: string
  onChange: (name: string) => void
}) {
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
    <div className="flex h-9 w-full max-w-60 items-center gap-2 rounded-lg border border-border bg-secondary px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring [&_svg]:size-4 [&_svg]:shrink-0">
      <SearchIcon aria-hidden />
      <Input
        type="search"
        aria-label="Search files"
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
}: {
  first: LibraryItem[]
  query: Query
  view: LibraryView
  more: boolean
}) {
  const inBrowser = useHydrated()
  const { chats } = useChatList()
  const [loadedItems, setItems] = useState(first)
  const [done, setDone] = useState(!more || first.length < LIBRARY_PAGE)
  const [loaded, setLoaded] = useState(first)
  if (first !== loaded) {
    setLoaded(first)
    setItems(first)
    setDone(!more || first.length < LIBRARY_PAGE)
  }
  const [viewing, setViewing] = useState<number | null>(null)
  const [reading, setReading] = useState<LibraryItem | null>(null)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const sentinel = end.current
    const last = loadedItems.at(-1)
    if (done || sentinel === null || last === undefined) return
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
          loading = false
        }
      )
    })
    observer.observe(sentinel)
    return () => {
      stale = true
      observer.disconnect()
    }
  }, [loadedItems, done, query])
  const listed = new Set(chats.map((chat) => chat.id))
  const items = loadedItems.filter((item) => listed.has(item.chatId))
  if (items.length === 0 && done) return <Nothing query={query} />
  if (!inBrowser) return null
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
                  <FileActions item={item} className="me-1.5" />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {!done && <div ref={end} className="h-px" />}
      <LibraryViewer
        images={images}
        at={at === -1 ? null : at}
        onAt={(next) => setViewing(images[next]?.seq ?? null)}
        onClose={() => setViewing(null)}
      />
      <DocumentReader item={reading} onClose={() => setReading(null)} />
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
