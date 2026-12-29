// The signed-in shell: sidebar column on a computer (rail via toggle or ⌘B), drawer on a phone.
// The chat list renders only in the browser (it needs the time zone).
// ScriptOnce notes a phone-header tap before hydration and the button replays it.
import {
  useDeferredValue,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  Link,
  ScriptOnce,
  useNavigate,
  useSearch,
} from "@tanstack/react-router"
import { CheckIcon, EllipsisIcon, FilesIcon, Trash2Icon } from "lucide-react"

import type { FilesSeed } from "@/lib/chat/library-items"
import {
  AccountButton,
  AccountRow,
  type Account,
} from "@/components/chat/account-row"
import type { DialogController } from "@/components/ui/dialog"
import { useHoldGuard } from "@/lib/hold-guard"
import { ChatMenuContent, RenameField } from "@/components/chat/chat-actions"
import { useChatList, type ChatRef } from "@/components/chat/chat-list"
import {
  createFilesController,
  FilesDialog,
  preloadFiles,
} from "@/components/library/files-dialog"
import {
  createSearchController,
  SearchButton,
  SearchDialog,
  SearchField,
} from "@/components/chat/search"
import {
  createSettingsController,
  SettingsDialog,
} from "@/components/settings/settings-dialog"
import {
  DropdownMenu,
  DropdownMenuContextTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { PrivateChatIcon } from "@/components/ui/chat-icons"
import { NewChatGlyph } from "@/components/ui/new-chat-glyph"
import { useChatsSection, useThemeShortcut } from "@/components/ui/preferences"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  NEW_CHAT_SHORTCUT,
  Sidebar,
  SidebarDrawer,
  SidebarDrawerContent,
  SidebarDrawerOutlet,
  SidebarDrawerTrigger,
  HEADER_END,
  SidebarBar,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupCollapsible,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  sidebarMenuButtonVariants,
  SidebarRowEdit,
  SidebarTrigger,
  useNewChatShortcut,
} from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { groupChats, isChatSort, sortChats } from "@/lib/chat/groups"
import { chatIntent } from "@/lib/chat/messages-cache"
import { pickedChats, toggleId } from "@/lib/chat/selection"
import type { Customize } from "@/lib/ai/style"
import { textDirection } from "@/lib/direction"
import { cn } from "@/lib/utils"
import { usePhone } from "@/lib/media"
import { saveSidebarCollapsed } from "@/lib/sidebar"
import type { ChatSummary } from "@/lib/chat/store"

const NO_CHATS: ChatSummary[] = []

const TRIGGER_ID = "sidebar-trigger"

/** Runs from the server's HTML, before React: notes an early press on the sidebar button. */
const EARLY_TAP = `(() => {
  const note = (event) => {
    if (event.target.closest?.('#${TRIGGER_ID}')) early.tapped = true
  }
  const early = { tapped: false, stop: () => document.removeEventListener("click", note, true) }
  window.sidebarEarlyTap = early
  document.addEventListener("click", note, true)
})()`

function takeEarlyTap(): boolean {
  if (!("sidebarEarlyTap" in window)) return false
  const early = window.sidebarEarlyTap
  delete window.sidebarEarlyTap
  if (typeof early !== "object" || early === null) return false
  if ("stop" in early && typeof early.stop === "function") early.stop()
  return "tapped" in early && early.tapped === true
}

let movedRow: { id: string; until: number } | null = null

const ROW_ACTION_INSET = -6

const SHOW_FIRST = 30

const FIRST_SCREEN = 40

export function ChatSidebar({
  account,
  customize,
  collapsed: startCollapsed,
  children,
}: {
  account: Account
  customize: Customize
  collapsed: boolean
  children: ReactNode
}) {
  const phone = usePhone()
  const navigate = useNavigate()
  useNewChatShortcut(() => void navigate({ to: "/" }))
  useThemeShortcut()
  const { chats, deleteMany } = useChatList()
  const [open, setOpen] = useState(false)
  const [opened, setOpened] = useState(false)
  // The drawer's selection mode: null is off, a set is the ticked chats. A closed drawer is never selecting.
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null)
  const picked = pickedChats(chats, selected)
  const close = () => {
    setOpen(false)
    setSelected(null)
  }
  // A phone turned sideways passes the computer breakpoint, which hides the drawer without telling it: reset, or it reopens on the way back.
  if (phone === false && open) close()
  const [search] = useState(createSearchController)
  const [files] = useState(createFilesController)
  const [filesOpen, setFilesOpen] = useState(false)
  // A /library link arrives as ?find=files&tab=&q=: open Files with them, then clear the address.
  const { find, tab, q } = useSearch({ from: "/_app" })
  const [seed, setSeed] = useState<FilesSeed>()
  useEffect(() => {
    if (find !== "files") return
    // oxlint-disable-next-line react/set-state-in-effect -- the link is read once, then leaves the address
    setSeed({ tab, q })
    void files.open()
    void navigate({
      to: ".",
      search: (prev) => ({ data: prev.data }),
      replace: true,
    })
  }, [find, tab, q, files, navigate])
  const [settings] = useState(createSettingsController)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (takeEarlyTap()) trigger.current?.click()
  }, [])
  const [collapsed, setCollapsed] = useState(startCollapsed)
  const [instant, setInstant] = useState(false)
  function toggle(fromKeyboard: boolean) {
    setInstant(fromKeyboard)
    setCollapsed(!collapsed)
    saveSidebarCollapsed(!collapsed)
  }
  useEffect(() => {
    if (!instant) return
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setInstant(false))
    })
    return () => cancelAnimationFrame(frame)
  }, [instant])
  return (
    <div className="sticky top-0 flex keyboard-fit h-dvh overflow-x-clip bg-background text-foreground">
      <Sidebar
        aria-label="Chats"
        collapsed={collapsed}
        instant={instant}
        className="fitted:h-dvh"
      >
        <SidebarTrigger
          collapsed={collapsed}
          shortcut={phone === false}
          onToggle={toggle}
        >
          <SearchButton controller={search} />
        </SidebarTrigger>
        <div className="mb-1 hidden ps-3 group-data-[collapsible=icon]/sidebar:flex">
          <SearchButton controller={search} tooltipSide="right" />
        </div>
        <div className="relative z-10 flex flex-col gap-1 bg-sidebar px-2.5">
          <NewChatLink />
          <FilesRow files={files} open={filesOpen} tooltip={collapsed} />
        </div>
        {phone === false && <ChatList chats={chats} />}
        <SidebarFooter>
          <AccountRow
            account={account}
            settings={settings}
            tooltip={collapsed}
          />
        </SidebarFooter>
      </Sidebar>
      <SidebarDrawer
        open={open && phone === true}
        onOpenChange={(next, details) => {
          if (
            details.reason === "escape-key" &&
            details.event?.target instanceof Element &&
            details.event.target.closest("[data-slot=sidebar-row-edit]") !==
              null
          )
            details.cancel()
          else {
            setOpen(next)
            if (!next) setSelected(null)
          }
        }}
        onOpenChangeComplete={setOpened}
      >
        <SidebarDrawerOutlet className="relative flex min-w-0 flex-1 flex-col">
          <header className="pointer-events-none relative z-10 box-content flex h-header shrink-0 items-center gap-2 px-4 pt-safe md:hidden">
            <ScriptOnce>{EARLY_TAP}</ScriptOnce>
            <SidebarDrawerTrigger
              id={TRIGGER_ID}
              ref={trigger}
              className="pointer-events-auto"
            />
            <div id={HEADER_END} className="pointer-events-auto ms-auto" />
          </header>
          {children}
        </SidebarDrawerOutlet>
        {phone === true && (
          <SidebarDrawerContent title="Chats">
            {selected === null && (
              <>
                <div aria-hidden className="h-sidebar-header shrink-0" />
                <div className="relative z-10 flex flex-col gap-1 bg-background px-2.5 pb-1">
                  <FilesRow
                    files={files}
                    open={filesOpen}
                    tooltip={false}
                    onClick={close}
                  />
                </div>
              </>
            )}
            <ChatList
              chats={chats}
              limit={opened ? undefined : FIRST_SCREEN}
              onPick={close}
              clearBar
              selection={{ selected, onChange: setSelected }}
            />
            <SidebarBar
              className={selected === null ? undefined : "justify-center"}
            >
              {selected === null ? (
                <>
                  <AccountButton account={account} settings={settings} />
                  <SearchField controller={search} onClick={close} />
                  <NewChatButton onClick={close} />
                </>
              ) : (
                <Button
                  variant="glass"
                  size="bar"
                  aria-label="Delete"
                  data-agent-confirm="Delete the selected chats"
                  disabled={picked.length === 0}
                  onClick={() => {
                    deleteMany(picked)
                    setSelected(null)
                  }}
                >
                  <Trash2Icon aria-hidden className="text-destructive" />
                </Button>
              )}
            </SidebarBar>
          </SidebarDrawerContent>
        )}
      </SidebarDrawer>
      <SearchDialog
        controller={search}
        onPick={close}
        tools={{ settings, toggleSidebar: () => toggle(false) }}
      />
      <FilesDialog
        controller={files}
        onOpenChange={setFilesOpen}
        seed={seed}
        onSeedUsed={() => setSeed(undefined)}
      />
      <SettingsDialog
        controller={settings}
        account={account}
        customize={customize}
      />
    </div>
  )
}

/** The round glass New Chat button with the accent plus, for the drawer's bar. It opens a small menu (a popover, not a sheet) of New chat and Private chat; both close the drawer. */
function NewChatButton({ onClick }: { onClick?: () => void }) {
  return (
    <DropdownMenu presentation="popover">
      <DropdownMenuTrigger
        render={
          <Button
            variant="glass"
            size="bar"
            aria-label="New Chat"
            aria-keyshortcuts="Meta+J Control+J"
          />
        }
      >
        <NewChatGlyph className="size-6" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" className="w-52">
        <DropdownMenuItem
          className="min-h-11"
          render={<Link to="/" />}
          onClick={onClick}
        >
          <NewChatGlyph aria-hidden />
          New chat
        </DropdownMenuItem>
        <DropdownMenuItem
          className="min-h-11"
          render={<Link to="/private" />}
          onClick={onClick}
        >
          <PrivateChatIcon aria-hidden />
          Private chat
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function NewChatLink() {
  return (
    <NewChatTooltip
      tooltip
      side="right"
      render={<SidebarMenuButton variant="raised" render={<Link to="/" />} />}
    >
      <NewChatGlyph />
      <span>New Chat</span>
    </NewChatTooltip>
  )
}

/** The "Files" row under New Chat: opens Files alone, and stays lit while it is open. */
function FilesRow({
  files,
  open,
  tooltip,
  onClick,
}: {
  files: DialogController
  open: boolean
  tooltip: boolean
  onClick?: () => void
}) {
  return (
    <Tooltip disabled={!tooltip}>
      <TooltipTrigger
        render={
          <SidebarMenuButton
            variant="nav"
            aria-current={open ? "true" : undefined}
            onPointerEnter={preloadFiles}
            onClick={() => {
              onClick?.()
              void files.open()
            }}
          />
        }
      >
        <FilesIcon aria-hidden />
        <span>Files</span>
      </TooltipTrigger>
      <TooltipContent side="right">Files</TooltipContent>
    </Tooltip>
  )
}

function NewChatTooltip({
  tooltip,
  side,
  render,
  children,
}: {
  tooltip: boolean
  side?: React.ComponentProps<typeof TooltipContent>["side"]
  render: React.ReactElement
  children: React.ReactNode
}) {
  return (
    <Tooltip disabled={!tooltip} shortcut={NEW_CHAT_SHORTCUT}>
      <TooltipTrigger render={render}>{children}</TooltipTrigger>
      <TooltipContent side={side}>
        New Chat
        <TooltipShortcut />
      </TooltipContent>
    </Tooltip>
  )
}

function ChatList({
  chats,
  limit,
  onPick,
  clearBar = false,
  selection,
}: {
  chats: ChatSummary[]
  limit?: number
  onPick?: () => void
  clearBar?: boolean
  /** The phone drawer's selection mode (src/lib/chat/selection.ts); left out on a computer. */
  selection?: Selection
}) {
  const [renaming, setRenaming] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const { sort, setSort } = useChatsSection()
  const [open, setOpen] = useChatsOpen(selection)
  const sorted = sortChats(chats, sort)
  const pinCount = sorted.filter((chat) => chat.pinned).length
  const more = !all && sorted.length - pinCount > SHOW_FIRST
  const capped = more ? sorted.slice(0, pinCount + SHOW_FIRST) : sorted
  const listed = limit === undefined ? capped : capped.slice(0, limit)
  const shown = useDeferredValue(listed, NO_CHATS)
  const groups = groupChats(shown, Date.now(), sort)
  const pinned = groups.filter((group) => group.label === "Pinned")
  const dated = groups.filter((group) => group.label !== "Pinned")
  const list = useRef<HTMLDivElement>(null)
  const focusNext = useRef<string | null>(null)
  useEffect(() => {
    const id = focusNext.current
    if (id === null) return
    const row = list.current?.querySelector<HTMLElement>(
      `a[href*="/c/${CSS.escape(id)}"]`
    )
    if (!row) return
    row.focus()
    focusNext.current = null
  }, [shown])
  const showMore = () => {
    focusNext.current = sorted[pinCount + SHOW_FIRST]?.id ?? null
    setAll(true)
  }
  const stopRenaming = () => setRenaming(null)
  // A press while a rename is open ends the rename; it doesn't also open the chat under the finger (the keyboard closing moves the rows, and a long-press would land on a link).
  const pressedWhileRenaming = useRef(false)
  const rows = (chats: ChatSummary[]) =>
    chats.map((chat) => (
      <ChatRow
        key={chat.id}
        id={chat.id}
        title={chat.title}
        pinned={chat.pinned}
        renaming={chat.id === renaming}
        onRename={setRenaming}
        onRenamed={stopRenaming}
        onPick={onPick}
        {...rowSelection(selection, chat.id)}
      />
    ))
  // What a "Select all" ticks: the rows on screen (pinned, and the rest unless Chats is folded), not chats nobody sees.
  const onScreen = [...pinned, ...(open ? dated : [])].flatMap(
    (group) => group.chats
  )
  return (
    <>
      <SelectionHeader
        selection={selection}
        count={pickedChats(chats, selection?.selected ?? null).length}
        onScreen={onScreen.map(({ id }) => id)}
      />
      <ScrollArea
        // A role, so its name is allowed (axe: aria-prohibited-attr).
        role="group"
        aria-label="Chat list"
        fade
        className="-mt-list-overlap flex-1 fade-size-long group-data-[collapsible=icon]/sidebar:hidden"
      >
        <div
          ref={list}
          className={
            clearBar ? "pt-list-overlap pb-drawer-bar" : "pt-list-overlap pb-2"
          }
          onPointerDownCapture={() => {
            pressedWhileRenaming.current = renaming !== null
          }}
          onClickCapture={(event) => {
            if (!pressedWhileRenaming.current) return
            pressedWhileRenaming.current = false
            if (event.target instanceof Element && event.target.closest("a"))
              event.preventDefault()
          }}
        >
          {pinned.map((group) => (
            <ChatGroup key={group.label} label={group.label}>
              {rows(group.chats)}
            </ChatGroup>
          ))}
          <SidebarGroupCollapsible
            label="Chats"
            open={open}
            onOpenChange={setOpen}
            actions={
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<SidebarGroupAction aria-label="Chats options" />}
                >
                  <EllipsisIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuRadioGroup
                    value={sort}
                    onValueChange={(value) => {
                      if (isChatSort(value)) setSort(value)
                    }}
                  >
                    <DropdownMenuLabel>Sort chats by</DropdownMenuLabel>
                    <DropdownMenuRadioItem value="updatedAt" closeOnSelect>
                      Last activity
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="createdAt" closeOnSelect>
                      Date created
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            }
          >
            {dated.map((group) => (
              <ChatGroup key={group.label} label={group.label}>
                {rows(group.chats)}
              </ChatGroup>
            ))}
            {more && (
              <div className="px-1.5 py-0.5">
                <div className="mx-1">
                  <SidebarMenuButton variant="more" onClick={showMore}>
                    Show more
                  </SidebarMenuButton>
                </div>
              </div>
            )}
          </SidebarGroupCollapsible>
        </div>
      </ScrollArea>
    </>
  )
}

/** The Chats section's open state. Selecting keeps it open: a folded row can't stay ticked unseen, so what is ticked is always what Delete removes. */
function useChatsOpen(selection: Selection | undefined) {
  const { open, setOpen } = useChatsSection()
  const selecting = (selection?.selected ?? null) !== null
  return [
    open || selecting,
    (next: boolean) => !selecting && setOpen(next),
  ] as const
}

type Selection = {
  selected: ReadonlySet<string> | null
  onChange: (next: ReadonlySet<string> | null) => void
}

/** What a row needs from the selection: ticked or not and how to flip it while selecting, and "Select" in its menu while not. */
function rowSelection(selection: Selection | undefined, id: string) {
  if (selection === undefined) return {}
  const { selected, onChange } = selection
  if (selected === null) return { onSelectChats: () => onChange(new Set([id])) }
  return {
    selecting: {
      checked: selected.has(id),
      toggle: () => onChange(toggleId(selected, id)),
    },
  }
}

/** The drawer's top in selection mode: "N selected" (announced as it changes), a round ⋯ (Select all ticks the rows on screen, Deselect all) and a round ✓ that leaves selection. It takes the place of the spacer above the list, and is nothing when not selecting. */
function SelectionHeader({
  selection,
  count,
  onScreen,
}: {
  selection: Selection | undefined
  count: number
  onScreen: string[]
}) {
  if (selection === undefined || selection.selected === null) return null
  const { onChange } = selection
  return (
    <div className="relative z-10 flex h-sidebar-header shrink-0 items-center gap-2 bg-background px-2.5">
      <div
        role="status"
        className="ms-1 min-w-0 flex-1 truncate ps-3 text-row font-medium text-foreground"
      >
        {count} selected
      </div>
      <DropdownMenu presentation="popover">
        <DropdownMenuTrigger
          render={
            <Button
              variant="glass"
              size="glass"
              aria-label="Selection options"
            />
          }
        >
          <EllipsisIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-52">
          <DropdownMenuItem
            className="min-h-11"
            onSelect={() => onChange(new Set(onScreen))}
          >
            Select all
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11"
            onSelect={() => onChange(new Set())}
          >
            Deselect all
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="glass"
        size="glass"
        aria-label="Done"
        onClick={() => onChange(null)}
      >
        <CheckIcon aria-hidden />
      </Button>
    </div>
  )
}

function ChatGroup({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <SidebarGroup label={label}>
      <SidebarMenu>{children}</SidebarMenu>
    </SidebarGroup>
  )
}

function ChatRow({
  id,
  title,
  pinned,
  renaming,
  onRename,
  onRenamed,
  onPick,
  selecting,
  onSelectChats,
}: ChatRef & {
  renaming: boolean
  onRename: (id: string) => void
  onRenamed: () => void
  onPick?: () => void
  /** In selection mode: whether this row is ticked and how to flip it. */
  selecting?: { checked: boolean; toggle: () => void }
  onSelectChats?: () => void
}) {
  const chat = { id, title, pinned }
  const action = useRef<HTMLButtonElement>(null)
  const hold = useHoldGuard()
  const link = useRef<HTMLButtonElement>(null)
  // On touch the ⋯ is hidden from the eye, so focus goes back to the row itself, not to a control nobody sees.
  const focusTarget = () =>
    matchMedia("(pointer: coarse)").matches ? link.current : action.current
  const rowFocus = {
    get current() {
      return focusTarget()
    },
  }
  const name = title ?? "New chat"
  useEffect(() => {
    if (movedRow?.id !== id) return
    if (Date.now() < movedRow.until) focusTarget()?.focus()
    movedRow = null
  }, [id])
  if (selecting)
    return (
      <SidebarMenuItem>
        {/* The row's own look (size, padding, selected fill), so the list doesn't change size when selecting starts. */}
        <label
          data-sidebar-row=""
          className={cn(
            sidebarMenuButtonVariants({ variant: "chat" }),
            "gap-3 pe-3 has-data-checked:bg-sidebar-accent has-data-checked:text-sidebar-accent-foreground"
          )}
        >
          <span dir={textDirection(name)}>{name}</span>
          <Checkbox
            checked={selecting.checked}
            onCheckedChange={selecting.toggle}
          />
        </label>
      </SidebarMenuItem>
    )
  if (renaming)
    return (
      <SidebarMenuItem>
        <SidebarRowEdit>
          <RenameField chat={chat} onClose={onRenamed} returnFocus={rowFocus} />
        </SidebarRowEdit>
      </SidebarMenuItem>
    )
  // The menu sits inside the <li> (a popup renders in place); the trigger area adds no box of its own.
  return (
    <SidebarMenuItem>
      <DropdownMenu onOpenChange={hold.onOpenChange}>
        <DropdownMenuContextTrigger className="contents">
          {/* No router preload: it would fetch the session per row the pointer crosses. */}
          <SidebarMenuButton
            render={
              // Not draggable: iOS lifts a dragged link's row over the menu a long-press opens.
              <Link
                to="/c/$id"
                params={{ id }}
                preload={false}
                draggable={false}
              />
            }
            onClick={onPick}
            ref={link}
            onClickCapture={hold.onClickCapture}
            className="no-touch-callout"
            {...chatIntent(id)}
          >
            <span dir={textDirection(name)}>{name}</span>
          </SidebarMenuButton>
          <SidebarMenuAction ref={action} aria-label={`Actions for ${name}`}>
            <EllipsisIcon aria-hidden />
          </SidebarMenuAction>
        </DropdownMenuContextTrigger>
        <ChatMenuContent
          chat={chat}
          className="data-[presentation=popover]:w-sidebar-row"
          alignOffset={ROW_ACTION_INSET}
          onRename={() => onRename(id)}
          onSelectChats={onSelectChats}
          onPin={() => {
            movedRow = { id, until: Date.now() + 3000 }
          }}
        />
      </DropdownMenu>
    </SidebarMenuItem>
  )
}
