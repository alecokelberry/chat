// Search's dialog and list (search.tsx loads this apart): ui-sdk's Command over the actions and the chat list.
// Typing adds message matches from the server; from md a preview of the highlighted chat (or a line about the highlighted action) sits beside the list.
import {
  createContext,
  lazy,
  Suspense,
  use,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import type { UIMessage } from "ai"
import { CircleXIcon, EllipsisIcon, PencilIcon } from "lucide-react"
import { Link, useNavigate } from "@tanstack/react-router"

import type { FilesSeed, LibraryTab } from "@/lib/chat/library-items"

import {
  ACTION_VALUES,
  actionOf,
  ACTIONS,
  type ActionTools,
  type PanelTools,
} from "@/components/chat/search-actions"
import {
  FilesBoundary,
  SideSwitch,
  type Side,
} from "@/components/chat/search-side"
import { ChatMenuContent, RenameField } from "@/components/chat/chat-actions"
import { useChatList } from "@/components/chat/chat-list"
import { ThreadPreview } from "@/components/chat/thread"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemEnd,
  CommandItemLines,
  CommandItemText,
  CommandList,
  CommandMatchText,
  CommandPreview,
  CommandRow,
  CommandRowAction,
  CommandFieldEdit,
  CommandStatus,
  CommandWindow,
  createCommandController,
  fuzzyScore,
  fuzzyThen,
  openRowActions,
  useAsyncOptions,
  useCommandWindow,
  type CommandData,
  type CommandDataItem,
  type MatchSegment,
} from "@/components/ui/command"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  type DialogController,
} from "@/components/ui/dialog"
import { ChatIcon } from "@/components/ui/chat-icons"
import { Button } from "@/components/ui/button"
import { Kbd, KbdKeys } from "@/components/ui/kbd"
import { DropdownMenu } from "@/components/ui/dropdown-menu"
import { useToggleTheme } from "@/components/ui/preferences"
import { toast } from "@/components/ui/toast"
import { useSignOut } from "@/lib/auth/use-sign-out"
import { findInMessages, indexOlderChats, QUERY_MAX } from "@/lib/chat/list"
import { sortChats } from "@/lib/chat/groups"
import { marksOf } from "@/lib/chat/match-marks"
import { chatIntent } from "@/lib/chat/messages-cache"
import { nextSection } from "@/lib/chat/next-section"
import { relativeTime } from "@/lib/chat/relative-time"
import type { ChatSummary } from "@/lib/chat/store"
import { usePhone } from "@/lib/media"

const toItem = (chat: ChatSummary): CommandDataItem => ({
  value: chat.id,
  label: chat.title ?? "New chat",
})

const RECENT = 50

export function SearchPanel({
  controller,
  content,
  onPick,
  tools,
  seed,
  onSeedUsed,
  takeTyping,
}: {
  controller: DialogController
  content: RefObject<HTMLDivElement | null>
  onPick?: () => void
  tools: PanelTools
  /** Opens on Files with this tab and name, as a /library link asks. */
  seed?: FilesSeed
  onSeedUsed?: () => void
  /** Letters typed before the field took focus. */
  takeTyping: () => string
}) {
  // iOS draws the caret where the field was while the sheet slides and the keyboard rises: show it once both settle.
  const [settled, setSettled] = useState(false)
  // Each open starts fresh, even one that catches the dialog as it closes; a link that asks for Files starts a body of its own.
  const [opens, setOpens] = useState(0)
  // On a phone Search opens from the drawer, which closes as it opens: focus goes to the header's sidebar button, not to the removed Search button.
  const phone = usePhone()
  const picked = useRef(false)
  const startedAt = useRef("")
  return (
    <Dialog
      controller={controller}
      onOpenChange={(open) => {
        if (open) {
          picked.current = false
          setOpens((count) => count + 1)
        } else takeTyping()
      }}
      onOpenChangeComplete={(open) => {
        if (!open) {
          if (picked.current) focusComposerSoon(startedAt.current)
          setSettled(false)
          onSeedUsed?.()
          return
        }
        void viewportSettled().then(() => setSettled(controller.isOpen()))
      }}
    >
      <DialogContent
        ref={content}
        wide
        screen
        finalFocus={phone === true ? "#sidebar-trigger" : undefined}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <SearchBody
          key={`${opens}:${seed === undefined}`}
          close={() => controller.close()}
          onPick={() => {
            picked.current = true
            startedAt.current = location.pathname
            onPick?.()
          }}
          tools={tools}
          seed={seed}
          settled={settled}
          takeTyping={takeTyping}
        />
      </DialogContent>
    </Dialog>
  )
}

const LibraryFiles = lazy(() => import("@/components/library/library-files"))

/** Chats or Files under one switch; Files (the old Library) loads when it first opens. The tab and name live here, so a trip to Chats and back keeps them. */
function SearchBody({
  close,
  onPick,
  tools,
  seed,
  settled,
  takeTyping,
}: {
  close: () => void
  onPick?: () => void
  tools: PanelTools
  seed?: FilesSeed
  settled: boolean
  takeTyping: () => string
}) {
  const [side, setSide] = useState<Side>(seed === undefined ? "chats" : "files")
  const [tab, setTab] = useState<LibraryTab>(seed?.tab ?? "all")
  const [name, setName] = useState(seed?.q ?? "")
  // Files opened by Enter on the Files action: the field it came from is gone, so Files' takes focus.
  const [fromKeys, setFromKeys] = useState(false)
  useEffect(() => {
    // Only Chats' field takes the letters typed while Search opened.
    if (side === "files") takeTyping()
  }, [side, takeTyping])
  return (
    <>
      {side === "files" ? (
        <FilesBoundary>
          <Suspense fallback={null}>
            <LibraryFiles
              tab={tab}
              name={name}
              onTab={setTab}
              onName={setName}
              focusField={fromKeys}
              onLeave={() => {
                onPick?.()
                close()
              }}
            />
          </Suspense>
        </FilesBoundary>
      ) : (
        <SearchChats
          close={close}
          onPick={onPick}
          tools={{
            ...tools,
            showFiles: (byKeys) => {
              setFromKeys(byKeys)
              setSide("files")
            },
          }}
          settled={settled}
          takeTyping={takeTyping}
        />
      )}
      {/* Last in the page, so a field is what Search's first focus lands on, and shown first; one instance, so a switch keeps focus. */}
      <SideSwitch side={side} onSide={setSide} className="order-first" />
    </>
  )
}

/** After a pick the chat opens behind the closing dialog, and its composer should take focus (a phone's keyboard stays down), as it would after Escape. */
function focusComposerSoon(from: string) {
  if (!matchMedia("(pointer: fine)").matches) return
  let frames = 0
  const tick = () => {
    const moved = location.pathname !== from
    const field = document.querySelector<HTMLElement>("[aria-label=Message]")
    if (moved && field !== null) return field.focus()
    if (++frames < 60) requestAnimationFrame(tick)
  }
  tick()
}

function viewportSettled() {
  return new Promise<void>((resolve) => {
    const viewport = window.visualViewport
    let quiet = 0
    const done = () => {
      clearTimeout(quiet)
      clearTimeout(cap)
      viewport?.removeEventListener("resize", wait)
      resolve()
    }
    const wait = () => {
      clearTimeout(quiet)
      quiet = window.setTimeout(done, 120)
    }
    const cap = window.setTimeout(done, 800)
    viewport?.addEventListener("resize", wait)
    wait()
  })
}

const WORDS = "words:"

const chatIdOf = (value: string) =>
  value.startsWith(WORDS) ? value.slice(WORDS.length) : value

type RowState = {
  chats: ReadonlyMap<string, ChatSummary>
  setRenaming: (id: string | null) => void
  field: RefObject<HTMLInputElement | null>
  menus: HTMLElement | null
  preview: (id: string | null) => void
}

const RowContext = createContext<RowState | null>(null)

function Previewed({ id }: { id: string }) {
  const state = use(RowContext)
  useEffect(() => {
    state?.preview(id)
    // No highlighted row left (nothing matches): the preview lets go of it.
    return () => state?.preview(null)
  }, [state, id])
  return null
}

function ChatRow({ id, children }: { id: string; children: ReactNode }) {
  const state = use(RowContext)
  const chat = state?.chats.get(id)
  if (state === null || chat === undefined) return children
  return (
    <CommandRow>
      {children}
      <DropdownMenu>
        <CommandRowAction
          aria-label={`Actions for ${chat.title ?? "New chat"}`}
        >
          <EllipsisIcon aria-hidden />
        </CommandRowAction>
        <ChatMenuContent
          chat={chat}
          onRename={() => state.setRenaming(id)}
          deletedFocus={() => state.field.current}
          container={state.menus}
        />
      </DropdownMenu>
    </CommandRow>
  )
}

const PREVIEW_AFTER = 120

function SearchPreview({ id }: { id: string | null }) {
  const { chats } = useChatList()
  const cache = useRef(new Map<string, UIMessage[]>())
  const [shown, setShown] = useState<{
    id: string
    messages: UIMessage[] | null
  } | null>(null)
  useEffect(() => {
    if (id === null || actionOf(id) !== undefined) return
    const cached = cache.current.get(id)
    if (cached !== undefined) {
      setShown({ id, messages: cached })
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/chats/${id}/get-messages`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`${response.status}`)
          const messages: UIMessage[] = await response.json()
          cache.current.set(id, messages)
          setShown({ id, messages })
        })
        .catch(() => {
          if (!controller.signal.aborted) setShown({ id, messages: null })
        })
    }, PREVIEW_AFTER)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [id])
  const action = id === null ? undefined : actionOf(id)
  const title = chats.find((chat) => chat.id === shown?.id)?.title
  return (
    <CommandPreview aria-label="Preview">
      {action !== undefined ? (
        <p className="m-auto text-center text-sm text-muted-foreground">
          {action.note}
        </p>
      ) : (
        shown !== null &&
        (shown.messages === null ? (
          <p className="text-sm text-muted-foreground">
            Couldn’t load this chat
          </p>
        ) : shown.messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {title ?? "New chat"} has no messages yet
          </p>
        ) : (
          <ThreadPreview messages={shown.messages} />
        ))
      )}
    </CommandPreview>
  )
}

type WordsItem = CommandDataItem & { line: MatchSegment[] }

function SearchChats({
  close,
  onPick,
  tools,
  settled,
  takeTyping,
}: {
  close: () => void
  onPick?: () => void
  tools: ActionTools
  settled: boolean
  takeTyping: () => string
}) {
  const { chats } = useChatList()
  const navigate = useNavigate()
  const field = useRef<HTMLInputElement>(null)
  const [command] = useState(createCommandController)
  const sections = useRef<string[][]>([])
  // ui-sdk places some highlights without onValueChange (a match that arrives), so each row says when it's highlighted.
  const [highlighted, setHighlighted] = useState<string | null>(null)
  // Rows bound before the dialog's content is in the page never highlight once moved in, so the recent rows wait for the first commit.
  const [mounted, setMounted] = useState(false)
  // oxlint-disable-next-line react/set-state-in-effect -- the rows must bind after the dialog is in the page
  useEffect(() => setMounted(true), [])
  const [renaming, setRenaming] = useState<string | null>(null)
  const renamed = chats.find((chat) => chat.id === renaming)
  const phone = usePhone()
  const toggleTheme = useToggleTheme()
  const signOut = useSignOut()
  const actionItems: CommandDataItem[] = ACTIONS.filter(
    (action) => !(action.computerOnly && phone === true)
  ).map(({ value, label }) => ({ value, label }))
  function runAction(value: string, event?: Event) {
    switch (value) {
      case "action:files":
        return tools.showFiles(event instanceof KeyboardEvent)
      case "action:theme":
        return toggleTheme()
      case "action:settings":
        return void tools.settings.open({ payload: "account" })
      case "action:usage":
        return void tools.settings.open({ payload: "usage" })
      case "action:sidebar":
        return tools.toggleSidebar()
      case "action:sign-out":
        return void signOut().catch(() => toast.error("Couldn't sign out"))
    }
  }
  const [menus, setMenus] = useState<HTMLDivElement | null>(null)
  const rows = {
    chats: new Map(chats.map((chat) => [chat.id, chat])),
    setRenaming,
    field,
    menus,
    preview: setHighlighted,
  }
  const groups: CommandData = [
    { type: "group", label: "Actions", items: actionItems },
    {
      type: "group",
      label: "Chats",
      items: sortChats(chats, "updatedAt").slice(0, RECENT).map(toItem),
    },
  ]
  const [query, setQuery] = useState("")
  const typed = query.trim() !== ""
  const found = useAsyncOptions(
    (text: string, { signal }: { signal: AbortSignal }) =>
      findInMessages({ data: { query: text.slice(0, QUERY_MAX) }, signal }),
    { minLength: 2 }
  )
  const { list, view, reveal } = useCommandWindow()
  const typedRef = useRef(query)
  useEffect(() => {
    typedRef.current = query
  }, [query])
  const { reload } = found
  useEffect(() => {
    void indexOlderChats().then(
      () => {
        if (typedRef.current.trim().length >= 2) reload()
      },
      () => undefined
    )
  }, [reload])
  const titles = new Map(chats.map((chat) => [chat.id, toItem(chat).label]))
  // A failed search leaves its last matches in `found.items`; they belong to an older query.
  const matched = found.status === "error" ? [] : found.items
  const words = matched.flatMap(({ id, snippet }): WordsItem[] => {
    const label = titles.get(id)
    if (label === undefined || fuzzyScore(label, query) > 0) return []
    return [{ value: WORDS + id, label, line: marksOf(snippet) }]
  })
  const items = [...actionItems, ...chats.map(toItem), ...words]
  const filter = fuzzyThen(
    words.map((item) => item.value),
    ACTION_VALUES
  )
  const toSection = (step: 1 | -1) => {
    const next = nextSection(sections.current, command.getValue(), step)
    if (next !== undefined) command.setValue(next)
  }
  return (
    <Command
      items={items}
      emptyItems={groups}
      filter={filter}
      status={found.status}
      controller={command}
      autoHighlight
      defaultValue="action:new-chat"
      onAction={(value, { event }) => {
        const action = actionOf(value)
        if (action !== undefined && action.to === undefined) {
          runAction(value, event)
          if (action.stays !== true) close()
          return
        }
        if (!(event instanceof MouseEvent || event instanceof KeyboardEvent)) {
          void (action?.to === undefined
            ? navigate({ to: "/c/$id", params: { id: chatIdOf(value) } })
            : navigate({ to: action.to }))
        }
        onPick?.()
        close()
      }}
      onQueryChange={(next) => {
        setQuery(next)
        found.setQuery(next.trim())
      }}
      onValueChange={(_, { index }) => {
        if (typed) reveal(index)
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      {renamed !== undefined && (
        <CommandFieldEdit icon={<PencilIcon aria-hidden />}>
          <RenameField
            chat={renamed}
            onClose={() => setRenaming(null)}
            returnFocus={field}
          />
        </CommandFieldEdit>
      )}
      <CommandInput
        ref={field}
        caretHidden={!settled}
        hidden={renamed !== undefined}
        aria-label="Search chats and actions"
        onFocus={() => {
          const early = takeTyping()
          if (early !== "") command.setQuery(early)
        }}
        // A computer has Escape.
        action={<DialogClose glass className="pointer-fine:hidden" />}
        clear={
          typed && (
            <Button
              variant="ghost"
              size="circle"
              aria-label="Clear text"
              className="hidden size-8 in-data-[presentation=sheet]:inline-flex"
              // Keeps the field focused, so the keyboard stays up.
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => {
                command.setQuery("")
                field.current?.focus()
              }}
            >
              <CircleXIcon className="size-icon" aria-hidden />
            </Button>
          )
        }
        placeholder="Search or type an action…"
        hint={
          <>
            Next section <Kbd>Tab</Kbd>
          </>
        }
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault()
            close()
          }
          if (
            event.key === "ContextMenu" ||
            (event.key === "F10" && event.shiftKey)
          )
            openRowActions(event)
          if (event.key === "Tab" && !event.altKey && !event.metaKey) {
            event.preventDefault()
            toSection(event.shiftKey ? -1 : 1)
          }
        }}
      />
      <RowContext value={rows}>
        <div className="flex min-h-0 flex-1">
          <div className="flex min-h-0 w-full flex-col md:w-dialog-list md:shrink-0">
            <CommandEmpty className="min-w-0 break-all">
              {(state) =>
                state.empty && !state.loading
                  ? `No chats match “${state.query.trim()}”`
                  : null
              }
            </CommandEmpty>
            <CommandList ref={list}>
              {(state) => {
                if (!typed) {
                  sections.current = state.items.map((entry) =>
                    isGroup(entry)
                      ? entry.items.filter(isCommand).map((item) => item.value)
                      : []
                  )
                  return mounted ? <Groups items={state.items} /> : null
                }
                const shown = state.items.filter(isCommand)
                const titles = shown.filter(
                  (item) => !item.value.startsWith(WORDS)
                )
                const matches = shown.slice(titles.length)
                const values = (list: CommandDataItem[]) =>
                  list.map((item) => item.value)
                sections.current = [
                  values(
                    titles.filter((item) => ACTION_VALUES.has(item.value))
                  ),
                  values(
                    titles.filter((item) => !ACTION_VALUES.has(item.value))
                  ),
                  values(matches),
                ]
                return (
                  <>
                    <CommandWindow items={titles} view={view}>
                      {(item, index) =>
                        ACTION_VALUES.has(item.value) ? (
                          <ActionResult
                            item={item}
                            index={index}
                            query={query}
                          />
                        ) : (
                          <Result item={item} index={index} query={query} />
                        )
                      }
                    </CommandWindow>
                    {matches.length > 0 && (
                      <CommandGroup>
                        <CommandGroupLabel>Messages</CommandGroupLabel>
                        {matches.map((item, offset) => (
                          <WordsResult
                            key={item.value}
                            item={item}
                            index={titles.length + offset}
                            line={
                              words.find((match) => match.value === item.value)
                                ?.line ?? []
                            }
                          />
                        ))}
                      </CommandGroup>
                    )}
                  </>
                )
              }}
            </CommandList>
            <CommandStatus>
              {(state) =>
                state.status === "error"
                  ? "Couldn’t search messages just now"
                  : null
              }
            </CommandStatus>
          </div>
          {phone === false && <SearchPreview id={highlighted} />}
        </div>
        <div ref={setMenus} />
      </RowContext>
    </Command>
  )
}

const isCommand = (entry: CommandData[number]): entry is CommandDataItem =>
  typeof entry !== "string" && !("type" in entry)

const isGroup = (
  entry: CommandData[number]
): entry is Extract<CommandData[number], { type: "group" }> =>
  typeof entry !== "string" && "type" in entry && entry.type === "group"

function Groups({ items }: { items: CommandData }) {
  let index = 0
  return items.map((entry) =>
    isGroup(entry) ? (
      <CommandGroup key={entry.label}>
        <CommandGroupLabel
          className={entry.label === "Actions" ? "sr-only" : undefined}
        >
          {entry.label}
        </CommandGroupLabel>
        {entry.items
          .filter(isCommand)
          .map((item) =>
            ACTION_VALUES.has(item.value) ? (
              <ActionResult key={item.value} item={item} index={index++} />
            ) : (
              <Result key={item.value} item={item} index={index++} />
            )
          )}
      </CommandGroup>
    ) : null
  )
}

function ActionResult({
  item,
  index,
  query,
}: {
  item: CommandDataItem
  index?: number
  query?: string
}) {
  const action = actionOf(item.value)
  if (action === undefined) return null
  const Icon = action.icon
  return (
    <CommandItem
      value={item.value}
      label={item.label}
      index={index}
      render={action.to === undefined ? undefined : <Link to={action.to} />}
      data-agent-confirm={action.confirm}
    >
      {(row) => (
        <>
          {row.highlighted && <Previewed id={item.value} />}
          <Icon aria-hidden />
          {query === undefined ? (
            <CommandItemText />
          ) : (
            <CommandMatchText text={item.label} query={query} />
          )}
          {action.shortcut !== undefined && (
            <KbdKeys shortcut={action.shortcut} className="ms-3 flex-none!" />
          )}
        </>
      )}
    </CommandItem>
  )
}

function Result({
  item,
  index,
  query,
}: {
  item: CommandDataItem
  index?: number
  query?: string
}) {
  const state = use(RowContext)
  const updatedAt = state?.chats.get(item.value)?.updatedAt
  return (
    <ChatRow id={item.value}>
      <CommandItem
        value={item.value}
        label={item.label}
        index={index}
        render={
          <Link to="/c/$id" params={{ id: item.value }} preload={false} />
        }
        {...chatIntent(item.value)}
      >
        {(row) => (
          <>
            {row.highlighted && <Previewed id={item.value} />}
            <ChatIcon aria-hidden />
            {query === undefined ? (
              <CommandItemText />
            ) : (
              <CommandMatchText text={item.label} query={query} />
            )}
            {updatedAt !== undefined && (
              <CommandItemEnd>
                {relativeTime(updatedAt, Date.now())}
              </CommandItemEnd>
            )}
          </>
        )}
      </CommandItem>
    </ChatRow>
  )
}

function WordsResult({
  item,
  index,
  line,
}: {
  item: CommandDataItem
  index: number
  line: readonly MatchSegment[]
}) {
  const id = item.value.slice(WORDS.length)
  return (
    <ChatRow id={id}>
      <CommandItem
        value={item.value}
        label={item.label}
        index={index}
        render={<Link to="/c/$id" params={{ id }} preload={false} />}
        {...chatIntent(id)}
      >
        {(state) => (
          <>
            {state.highlighted && <Previewed id={id} />}
            <ChatIcon aria-hidden />
            <CommandItemLines label={item.label} line={line} />
          </>
        )}
      </CommandItem>
    </ChatRow>
  )
}
