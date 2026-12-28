// Settings: one scrolling page, a profile header, then Appearance, Chats and Usage groups and Sign out once at the bottom; a dialog on a computer, a sheet on a phone.
// Its look is ui/settings-layout.tsx and ui/usage.tsx; settings-dialog.tsx loads it as its own chunk.
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useRouter } from "@tanstack/react-router"

import type { Account } from "@/components/chat/account-row"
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
import {
  SettingsCard,
  SettingsField,
  SettingsGroup,
  SettingsHeader,
  SettingsLayout,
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

export function Settings({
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
      {/* Offsets match the title row (h-14 md:h-16 below); settings.spec.ts checks they line up. */}
      <DialogClose className="absolute safe-end-3 top-9 z-10 md:top-4" />
      <SettingsLayout>
        <SettingsHeader>
          <div className="flex h-14 shrink-0 items-center text-2xl md:h-16">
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

function Profile({ account }: { account: Account }) {
  return (
    <div className="flex items-center gap-3 px-1">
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
      variant="outline"
      className="h-12 w-full shrink-0"
      data-agent-confirm={SIGN_OUT_CONFIRM}
      onClick={() =>
        void signOut().catch(() => toast.error("Couldn't sign out"))
      }
    >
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
