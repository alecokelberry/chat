// The signed-in shell: sidebar column on a computer (rail via toggle or ⌘B), drawer on a phone.
// The chat list renders only in the browser (it needs the time zone); rows are memoized.
// ScriptOnce notes a phone-header tap before hydration and the button replays it.
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react"
import { Link, ScriptOnce, useNavigate } from "@tanstack/react-router"
import { EllipsisIcon, LibraryIcon, PlusIcon, WalletIcon } from "lucide-react"

import { AccountMenu, type Account } from "@/components/chat/account-menu"
import { ChatMenuContent, RenameField } from "@/components/chat/chat-actions"
import { useChatList, type ChatRef } from "@/components/chat/chat-list"
import {
  createSearchController,
  SearchButton,
  SearchDialog,
} from "@/components/chat/search"
import {
  createSettingsController,
  SettingsDialog,
} from "@/components/chat/settings-dialog"
import { BrandMark } from "@/components/ui/brand-mark"
import {
  Menu,
  MenuContent,
  MenuGroupLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/ui/menu"
import { NewChatGlyph } from "@/components/ui/new-chat-glyph"
import { useChatsSection, useThemeShortcut } from "@/components/ui/preferences"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  NEW_CHAT_SHORTCUT,
  Sidebar,
  SidebarDrawer,
  SidebarDrawerContent,
  SidebarDrawerTrigger,
  SidebarGroup,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarRow,
  SidebarRowAction,
  SidebarRowEdit,
  SidebarSection,
  SidebarSectionAction,
  SidebarToggle,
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
import type { Customize } from "@/lib/ai/style"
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
  const { chats } = useChatList()
  const [open, setOpen] = useState(false)
  const [opened, setOpened] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const [search] = useState(createSearchController)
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
    <div className="sticky top-0 flex keyboard-fit h-dvh bg-background text-foreground">
      <Sidebar aria-label="Chats" collapsed={collapsed} instant={instant}>
        <SidebarToggle
          collapsed={collapsed}
          shortcut={phone === false}
          onToggle={toggle}
        >
          <SearchButton controller={search} />
        </SidebarToggle>
        <div className="mb-1 hidden ps-3 group-data-collapsed/sidebar:flex">
          <SearchButton controller={search} tooltipSide="right" />
        </div>
        <div className="relative z-10 flex flex-col gap-1 px-2.5">
          <NewChatLink />
          <NavLink
            to="/library"
            label="Library"
            icon={LibraryIcon}
            tooltip={collapsed}
          />
          <NavLink
            to="/budget"
            label="Budget"
            icon={WalletIcon}
            tooltip={collapsed}
          />
        </div>
        {phone === false && <ChatList chats={chats} />}
        <SidebarFooter>
          <AccountMenu
            account={account}
            settings={settings}
            tooltip={collapsed}
          />
        </SidebarFooter>
      </Sidebar>
      <div className="relative flex min-w-0 flex-1 flex-col">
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
            else setOpen(next)
          }}
          onOpenChangeComplete={setOpened}
          themeColor
        >
          <header className="box-content flex h-header shrink-0 items-center px-3 pt-safe md:hidden">
            <ScriptOnce>{EARLY_TAP}</ScriptOnce>
            <SidebarDrawerTrigger id={TRIGGER_ID} ref={trigger} />
            <div className="ms-1 flex">
              <SearchButton controller={search} tooltip={false} />
            </div>
          </header>
          {phone === true && (
            <SidebarDrawerContent title="Chats">
              <div className="flex h-sidebar-header shrink-0 items-center justify-between px-3">
                <BrandMark tone="icon" className="size-icon" />
                <SearchButton controller={search} tooltip={false} />
              </div>
              <SidebarHeader className="relative z-10">
                <NewChatLink onClick={close} tooltip={false} />
              </SidebarHeader>
              <div className="relative z-10 flex flex-col gap-1 px-2.5">
                <NavLink
                  to="/library"
                  label="Library"
                  icon={LibraryIcon}
                  onClick={close}
                  tooltip={false}
                />
                <NavLink
                  to="/budget"
                  label="Budget"
                  icon={WalletIcon}
                  onClick={close}
                  tooltip={false}
                />
              </div>
              <ChatList
                chats={chats}
                limit={opened ? undefined : FIRST_SCREEN}
                tooltip={false}
                onPick={close}
              />
              <SidebarFooter>
                <AccountMenu account={account} settings={settings} />
              </SidebarFooter>
            </SidebarDrawerContent>
          )}
        </SidebarDrawer>
        {children}
      </div>
      <SearchDialog
        controller={search}
        onPick={close}
        tools={{ settings, toggleSidebar: () => toggle(false) }}
      />
      <SettingsDialog
        controller={settings}
        account={account}
        customize={customize}
      />
    </div>
  )
}

function NewChatLink({
  onClick,
  tooltip = true,
}: {
  onClick?: () => void
  tooltip?: boolean
}) {
  return (
    <NewChatTooltip
      tooltip={tooltip}
      side="right"
      render={
        <SidebarRow
          variant="raised"
          render={<Link to="/" />}
          onClick={onClick}
        />
      }
    >
      <NewChatGlyph />
      <span>New Chat</span>
    </NewChatTooltip>
  )
}

function NavLink({
  to,
  label,
  icon: Icon,
  onClick,
  tooltip,
}: {
  to: "/library" | "/budget"
  label: string
  icon: ComponentType<{ "aria-hidden"?: boolean }>
  onClick?: () => void
  tooltip: boolean
}) {
  return (
    <Tooltip disabled={!tooltip}>
      <TooltipTrigger
        render={
          <SidebarRow
            variant="nav"
            render={<Link to={to} />}
            onClick={onClick}
          />
        }
      >
        <Icon aria-hidden />
        <span>{label}</span>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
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
  tooltip = true,
  onPick,
}: {
  chats: ChatSummary[]
  limit?: number
  tooltip?: boolean
  onPick?: () => void
}) {
  const [renaming, setRenaming] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const { open, setOpen, sort, setSort } = useChatsSection()
  const sorted = useMemo(() => sortChats(chats, sort), [chats, sort])
  const pinCount = sorted.filter((chat) => chat.pinned).length
  const more = !all && sorted.length - pinCount > SHOW_FIRST
  const listed = useMemo(() => {
    const shown = more ? sorted.slice(0, pinCount + SHOW_FIRST) : sorted
    return limit === undefined ? shown : shown.slice(0, limit)
  }, [sorted, more, pinCount, limit])
  const shown = useDeferredValue(listed, NO_CHATS)
  const groups = useMemo(
    () => groupChats(shown, Date.now(), sort),
    [shown, sort]
  )
  const [pinned, dated] = useMemo(
    () => [
      groups.filter((group) => group.label === "Pinned"),
      groups.filter((group) => group.label !== "Pinned"),
    ],
    [groups]
  )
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
  const stopRenaming = useCallback(() => setRenaming(null), [])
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
      />
    ))
  return (
    <ScrollArea
      // A role, so its name is allowed (axe: aria-prohibited-attr).
      role="group"
      aria-label="Chat list"
      fade
      className="-mt-list-overlap flex-1 fade-size-long group-data-collapsed/sidebar:hidden"
    >
      <div ref={list} className="pt-list-overlap pb-2">
        {pinned.map((group) => (
          <SidebarGroup key={group.label} label={group.label}>
            {rows(group.chats)}
          </SidebarGroup>
        ))}
        <SidebarSection
          label="Chats"
          open={open}
          onOpenChange={setOpen}
          actions={
            <>
              <Menu>
                <MenuTrigger
                  render={<SidebarSectionAction aria-label="Chats options" />}
                >
                  <EllipsisIcon aria-hidden />
                </MenuTrigger>
                <MenuContent align="end">
                  <MenuRadioGroup
                    value={sort}
                    onValueChange={(value) => {
                      if (isChatSort(value)) setSort(value)
                    }}
                  >
                    <MenuGroupLabel>Sort chats by</MenuGroupLabel>
                    <MenuRadioItem value="updatedAt" closeOnSelect>
                      Last activity
                    </MenuRadioItem>
                    <MenuRadioItem value="createdAt" closeOnSelect>
                      Date created
                    </MenuRadioItem>
                  </MenuRadioGroup>
                </MenuContent>
              </Menu>
              <NewChatTooltip
                tooltip={tooltip}
                render={
                  <SidebarSectionAction
                    aria-label="Start a chat"
                    render={<Link to="/" />}
                    onClick={onPick}
                  />
                }
              >
                <PlusIcon aria-hidden />
              </NewChatTooltip>
            </>
          }
        >
          {dated.map((group) => (
            <SidebarGroup key={group.label} label={group.label}>
              {rows(group.chats)}
            </SidebarGroup>
          ))}
          {more && (
            <div className="px-1.5 py-0.5">
              <div className="mx-1">
                <SidebarRow variant="more" onClick={showMore}>
                  Show more
                </SidebarRow>
              </div>
            </div>
          )}
        </SidebarSection>
      </div>
    </ScrollArea>
  )
}

const ChatRow = memo(function ChatRow({
  id,
  title,
  pinned,
  renaming,
  onRename,
  onRenamed,
  onPick,
}: ChatRef & {
  renaming: boolean
  onRename: (id: string) => void
  onRenamed: () => void
  onPick?: () => void
}) {
  const chat = { id, title, pinned }
  const action = useRef<HTMLButtonElement>(null)
  const name = title ?? "New chat"
  useEffect(() => {
    if (movedRow?.id !== id) return
    if (Date.now() < movedRow.until) action.current?.focus()
    movedRow = null
  }, [id])
  if (renaming)
    return (
      <SidebarItem>
        <SidebarRowEdit>
          <RenameField chat={chat} onClose={onRenamed} returnFocus={action} />
        </SidebarRowEdit>
      </SidebarItem>
    )
  return (
    <SidebarItem>
      {/* No router preload: it would fetch the session per row the pointer crosses. */}
      <SidebarRow
        render={<Link to="/c/$id" params={{ id }} preload={false} />}
        onClick={onPick}
        {...chatIntent(id)}
      >
        <span dir="auto">{name}</span>
      </SidebarRow>
      <Menu>
        <SidebarRowAction ref={action} aria-label={`Actions for ${name}`}>
          <EllipsisIcon aria-hidden />
        </SidebarRowAction>
        <ChatMenuContent
          chat={chat}
          className="data-[presentation=popover]:w-sidebar-row"
          alignOffset={ROW_ACTION_INSET}
          onRename={() => onRename(id)}
          onPin={() => {
            movedRow = { id, until: Date.now() + 3000 }
          }}
        />
      </Menu>
    </SidebarItem>
  )
})
