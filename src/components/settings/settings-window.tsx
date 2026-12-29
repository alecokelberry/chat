// Settings: on a computer one scrolling page (a profile header, then Appearance, Chats and Usage and Sign out once at the bottom) in a dialog;
// on a phone a list (profile card, a row per group, Sign out) whose rows open that group's page, sliding in from the side, in a sheet.
// Its look is ui/settings-layout.tsx and ui/usage.tsx; settings-dialog.tsx loads it as its own chunk.
import { useEffect, useEffectEvent, useId, useRef, useState } from "react"
import {
  ChartNoAxesColumnIcon,
  ChevronLeftIcon,
  LogOutIcon,
  PaletteIcon,
} from "lucide-react"
import { useRouter } from "@tanstack/react-router"

import type { Account } from "@/components/chat/account-row"
import { ChatIcon } from "@/components/ui/chat-icons"
import { AccentPicker } from "@/components/ui/accent-picker"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  useChatsSection,
  useCodeWrap,
  useTheme,
} from "@/components/ui/preferences"
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/ui/segmented-control"
import { Switch } from "@/components/ui/switch"
import { DialogClose, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import {
  SettingsCard,
  SettingsField,
  SettingsGroup,
  SettingsHeader,
  SettingsLayout,
  SettingsLink,
  SettingsRow,
  SettingsScroll,
} from "@/components/ui/settings-layout"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  SHARE_INSIDE_MIN,
  UsageBar,
  UsageLegend,
  UsageLegendItem,
  UsageSummary,
  UsageTotal,
} from "@/components/ui/usage"
import { toast } from "@/components/ui/toast"
import {
  CUSTOM_MAX,
  RESPONSE_STYLES,
  STYLE_NAMES,
  type Customize,
  type ResponseStyle,
} from "@/lib/ai/style"
import { authClient } from "@/lib/auth/client"
import { useBackCloses } from "@/lib/back-closes"
import { usePhone } from "@/lib/media"
import { getCustomizeNow } from "@/lib/auth/session"
import { SIGN_OUT_CONFIRM, useSignOut } from "@/lib/auth/use-sign-out"
import { getUsage } from "@/lib/chat/list"
import { initialsOf } from "@/lib/settings/initials"
import { isChatSort } from "@/lib/chat/groups"
import { SECTIONS, type SectionId } from "@/lib/settings/sections"
import type { UsageSplit } from "@/lib/settings/usage-split"

export type PageProps = { account: Account; customize: Customize }

const PAGES: Record<SectionId, (props: PageProps) => React.ReactNode> = {
  appearance: () => <AppearanceGroup />,
  chats: ({ customize }) => <ChatsGroup saved={customize} />,
  usage: () => <UsageGroup />,
}

export function Settings(props: {
  pages: PageProps
  open: boolean
  first?: SectionId
}) {
  return usePhone() === true ? (
    <PhoneSettings {...props} />
  ) : (
    <PageSettings {...props} />
  )
}

function PageSettings({
  pages,
  first,
}: {
  pages: PageProps
  first?: SectionId
}) {
  useEffect(() => {
    if (first !== undefined)
      document
        .getElementById(`settings-${first}`)
        ?.scrollIntoView({ block: "start" })
  }, [first])
  return (
    <>
      {/* Offsets match the title row (h-16 below); settings.spec.ts checks they line up. */}
      <DialogClose className="absolute safe-end-3 top-4 z-10" />
      <SettingsLayout>
        <SettingsHeader>
          <div className="flex h-16 shrink-0 items-center text-2xl">
            <DialogTitle>Settings</DialogTitle>
          </div>
        </SettingsHeader>
        <SettingsScroll>
          <Profile account={pages.account} />
          {SECTIONS.map((section) => (
            <SettingsGroup
              key={section.id}
              id={`settings-${section.id}`}
              title={section.label}
            >
              {PAGES[section.id](pages)}
            </SettingsGroup>
          ))}
          <SignOut />
        </SettingsScroll>
      </SettingsLayout>
    </>
  )
}

const slide = "absolute inset-0 flex flex-col bg-popover transition-pane"

/** A phone's Settings: the list stays mounted under its pages (so it keeps its scroll) and a page slides over it by transform alone. */
function PhoneSettings({
  pages,
  open,
  first,
}: {
  pages: PageProps
  open: boolean
  first?: SectionId
}) {
  const [page, setPage] = useState<SectionId | null>(first ?? null)
  const [theme] = useTheme()
  const rows = useRef<Partial<Record<SectionId, HTMLButtonElement | null>>>({})
  const lastPage = useRef(first ?? null)
  if (page !== null) lastPage.current = page
  // A finger can only tap what holds still, so Back doesn't slide with its page: it is one button over the pages, there at once.
  const back = () => setPage(null)
  // Focus goes back to the row that opened the page, whose own controls are going out of view.
  useEffect(() => {
    if (page === null && lastPage.current !== null)
      rows.current[lastPage.current]?.focus()
  }, [page])
  // Back, and Escape below, step out of a page before the sheet closes.
  useBackCloses(open && page !== null, () => setPage(null))
  return (
    <div
      role="presentation"
      className="relative flex min-h-0 flex-1 flex-col overflow-clip"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || page === null)
          return
        event.preventDefault()
        event.stopPropagation()
        back()
      }}
    >
      {page !== null && (
        <Button
          variant="glass"
          size="glass"
          aria-label="Back"
          className="absolute safe-start-3 top-2 z-20"
          onClick={back}
        >
          <ChevronLeftIcon className="size-icon rtl:rotate-180" aria-hidden />
        </Button>
      )}
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col transition-pane",
          page !== null && "invisible"
        )}
      >
        <SettingsLayout>
          <DialogClose glass className="absolute safe-start-3 top-2 z-10" />
          <SettingsHeader>
            <div className="flex h-14 shrink-0 items-center justify-center text-base font-medium">
              <DialogTitle>Settings</DialogTitle>
            </div>
          </SettingsHeader>
          <SettingsScroll>
            <Profile account={pages.account} card />
            <SettingsCard>
              {SECTIONS.map((section) => (
                <SettingsLink
                  key={section.id}
                  name={section.label}
                  ref={(node) => {
                    rows.current[section.id] = node
                  }}
                  icon={ICONS[section.id]}
                  value={
                    section.id === "appearance" ? THEME_NAMES[theme] : undefined
                  }
                  onClick={() => setPage(section.id)}
                />
              ))}
            </SettingsCard>
            <SignOut />
          </SettingsScroll>
        </SettingsLayout>
      </div>
      {SECTIONS.map((section) => (
        <SettingsPage
          key={section.id}
          title={section.label}
          open={page === section.id}
        >
          {PAGES[section.id](pages)}
        </SettingsPage>
      ))}
    </div>
  )
}

const ICONS = {
  appearance: PaletteIcon,
  chats: ChatIcon,
  usage: ChartNoAxesColumnIcon,
} as const

const THEME_NAMES = { light: "Light", dark: "Dark" } as const

function SettingsPage({
  title,
  open,
  children,
}: {
  title: string
  open: boolean
  children: React.ReactNode
}) {
  const heading = useId()
  return (
    <section
      aria-labelledby={heading}
      className={cn(
        slide,
        open ? "translate-x-0" : "invisible translate-x-full"
      )}
    >
      <SettingsHeader>
        <div className="flex h-14 shrink-0 items-center justify-center">
          <h2 id={heading} className="text-base font-medium">
            {title}
          </h2>
        </div>
      </SettingsHeader>
      <SettingsScroll>{children}</SettingsScroll>
    </section>
  )
}

function Profile({
  account,
  card = false,
}: {
  account: Account
  card?: boolean
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3",
        card ? "rounded-2xl bg-muted px-4 py-3" : "px-1"
      )}
    >
      <Avatar size="lg">
        <AvatarFallback>{initialsOf(account.name)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col">
        <p className="truncate text-base">{account.name}</p>
        <p className="truncate text-sm text-muted-foreground">
          {account.email}
        </p>
      </div>
    </div>
  )
}

function SignOut() {
  const signOut = useSignOut()
  return (
    <Button
      variant="danger"
      size="none"
      className="w-full shrink-0"
      data-agent-confirm={SIGN_OUT_CONFIRM}
      onClick={() =>
        void signOut().catch(() => toast.error("Couldn't sign out"))
      }
    >
      <LogOutIcon data-icon="inline-start" aria-hidden />
      Sign out
    </Button>
  )
}

function AppearanceGroup() {
  const [wrap, setWrap] = useCodeWrap()
  const [theme, setTheme] = useTheme()
  return (
    <SettingsCard>
      <SettingsRow name="Theme">
        <SegmentedControl
          aria-label="Theme"
          value={theme}
          onValueChange={(value) => {
            if (value === "light" || value === "dark") setTheme(value)
          }}
        >
          <SegmentedControlItem value="light">Light</SegmentedControlItem>
          <SegmentedControlItem value="dark">Dark</SegmentedControlItem>
        </SegmentedControl>
      </SettingsRow>
      <SettingsRow
        name="Accent color"
        description="Send button, New Chat and selection"
        className="flex-col items-stretch"
      >
        <AccentPicker />
      </SettingsRow>
      <SettingsField
        name="Wrap long code"
        description="Instead of scrolling sideways"
      >
        <Switch checked={wrap} onCheckedChange={setWrap} />
      </SettingsField>
    </SettingsCard>
  )
}

const SAVE_AFTER_MS = 600

function ChatsGroup({ saved }: { saved: Customize }) {
  const router = useRouter()
  const { sort, setSort } = useChatsSection()
  const [style, setStyle] = useState<ResponseStyle>(saved.style)
  const [custom, setCustom] = useState(saved.custom)
  const stored = useRef(saved)
  const typed = useRef(saved.custom)
  const touched = useRef(false)

  useEffect(() => {
    let open = true
    getCustomizeNow()
      .then((now) => {
        if (!open || now === null || touched.current) return
        stored.current = now
        typed.current = now.custom
        setStyle(now.style)
        setCustom(now.custom)
      })
      .catch(() => undefined)
    return () => {
      open = false
    }
  }, [])

  async function save(fields: Partial<Customize>) {
    const before = stored.current
    stored.current = { ...before, ...fields }
    const saved = await authClient
      .updateUser({
        responseStyle: fields.style,
        customInstructions: fields.custom,
      })
      .then(({ error }) => error === null)
      .catch(() => false)
    if (!saved) {
      toast.error(
        fields.style !== undefined
          ? "Couldn't save your response style"
          : "Couldn't save your custom instructions"
      )
      if (fields.style !== undefined) {
        stored.current = { ...stored.current, style: before.style }
        setStyle(before.style)
      }
      if (fields.custom !== undefined) {
        stored.current = { ...stored.current, custom: before.custom }
      }
      return
    }
    void router.invalidate()
  }

  function saveTyped() {
    if (typed.current === stored.current.custom) return
    void save({ custom: typed.current })
  }
  const saveTypedLater = useEffectEvent(saveTyped)

  useEffect(() => {
    const timer = setTimeout(saveTypedLater, SAVE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [custom])

  useEffect(() => () => saveTypedLater(), [])

  return (
    <SettingsCard>
      <SettingsRow name="Sort by">
        <SegmentedControl
          aria-label="Sort chats by"
          value={sort}
          onValueChange={(value) => {
            if (isChatSort(value)) setSort(value)
          }}
        >
          <SegmentedControlItem value="updatedAt">
            Activity
          </SegmentedControlItem>
          <SegmentedControlItem value="createdAt">Created</SegmentedControlItem>
        </SegmentedControl>
      </SettingsRow>
      <SettingsRow name="Response style">
        <Select<ResponseStyle>
          value={style}
          onValueChange={(next) => {
            if (next === null) return
            touched.current = true
            setStyle(next)
            void save({ style: next })
          }}
        >
          <SelectTrigger
            outline
            aria-label={`Response style: ${STYLE_NAMES[style]}`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RESPONSE_STYLES.map((option) => (
              <SelectItem
                key={option}
                value={option}
                label={STYLE_NAMES[option]}
              >
                {STYLE_NAMES[option]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsRow>
      {style === "custom" && (
        <SettingsField
          stacked
          name="Custom instructions"
          description={
            custom.length > CUSTOM_MAX - 200
              ? `${custom.length.toLocaleString()} of ${CUSTOM_MAX.toLocaleString()} characters`
              : "How Chat should answer: tone, length, format, anything"
          }
        >
          <Textarea
            variant="box"
            maxLength={CUSTOM_MAX}
            placeholder="Answer in British English, and keep code in TypeScript…"
            value={custom}
            onValueChange={(value) => {
              touched.current = true
              typed.current = value
              setCustom(value)
            }}
            onBlur={saveTyped}
          />
        </SettingsField>
      )}
    </SettingsCard>
  )
}

const whole = (value: number) => value.toLocaleString()

const short = (value: number) =>
  value < 10_000
    ? whole(value)
    : value.toLocaleString(undefined, {
        notation: "compact",
        maximumFractionDigits: 1,
      })

const percent = (value: number) => (value === 0 ? "under 1%" : `${value}%`)

const plural = (value: number, one: string, many: string) =>
  `${whole(value)} ${value === 1 ? one : many}`

function UsageGroup() {
  const [usage, setUsage] = useState<UsageSplit | null | undefined>()
  useEffect(() => {
    let current = true
    getUsage().then(
      (split) => {
        if (current) setUsage(split)
      },
      () => {
        if (current) setUsage(null)
      }
    )
    return () => {
      current = false
    }
  }, [])

  const parts = usage?.parts ?? []
  const named = parts.map((part) => `${part.name} ${part.percent}%`).join(", ")
  return (
    <SettingsCard label="All time" aria-busy={usage === undefined}>
      <UsageSummary>
        <UsageTotal
          value={usage ? short(usage.tokens) : "–"}
          unit="tokens"
          detail={
            usage === null
              ? "Couldn't load your usage"
              : usage === undefined
                ? "Loading…"
                : usage.replies === 0
                  ? "Your models' share shows here after your first reply"
                  : `${plural(usage.replies, "reply", "replies")} across your chats`
          }
        />
        <UsageBar
          parts={parts.map((part) => ({ ...part, amount: part.tokens }))}
          aria-label={
            parts.length === 0
              ? "No tokens used yet"
              : `Tokens by model: ${named}`
          }
        />
      </UsageSummary>
      {parts.length > 0 && (
        <UsageLegend aria-label="Tokens by model">
          {parts.map((part) => (
            <UsageLegendItem
              key={part.key}
              series={part.slot}
              name={part.name}
              share={
                part.percent < SHARE_INSIDE_MIN
                  ? percent(part.percent)
                  : undefined
              }
              detail={plural(part.replies, "reply", "replies")}
              value={plural(part.tokens, "token", "tokens")}
            />
          ))}
        </UsageLegend>
      )}
    </SettingsCard>
  )
}
