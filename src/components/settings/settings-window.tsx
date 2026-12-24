// Settings: one scrolling page of Account, Appearance, Customize and Usage groups, with a search that filters its rows; a dialog on a computer, a sheet on a phone.
// Its look is ui/settings-layout.tsx and ui/usage.tsx; settings-dialog.tsx loads it as its own chunk.
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useRouter } from "@tanstack/react-router"

import type { Account } from "@/components/chat/account-row"
import { AccentPicker } from "@/components/ui/accent-picker"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { useCodeWrap } from "@/components/ui/preferences"
import { Switch } from "@/components/ui/switch"
import { ThemeToggle } from "@/components/ui/theme-toggle"
import { DialogClose, DialogTitle } from "@/components/ui/dialog"
import {
  SettingsCard,
  SettingsEmpty,
  SettingsField,
  SettingsGroup,
  SettingsHeader,
  SettingsLayout,
  SettingsRow,
  SettingsScroll,
  SettingsSearch,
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
import { findSections, SECTIONS, type SectionId } from "@/lib/settings/sections"
import type { UsageSplit } from "@/lib/settings/usage-split"

export type PageProps = { account: Account; customize: Customize }

type Rows = { rows: readonly string[] }

const CUSTOMIZE_ROWS =
  SECTIONS.find((section) => section.id === "customize")?.settings.length ?? 0

/** Whether a group shows a row, given the names its search left in it. */
const has = (rows: readonly string[], ...names: string[]) =>
  names.some((name) => rows.includes(name))

const PAGES: Record<SectionId, (props: PageProps & Rows) => React.ReactNode> = {
  account: ({ account, rows }) => (
    <AccountGroup account={account} rows={rows} />
  ),
  appearance: ({ rows }) => <AppearanceGroup rows={rows} />,
  customize: ({ customize, rows }) => (
    <CustomizeGroup saved={customize} rows={rows} />
  ),
  usage: () => <UsageGroup />,
}

export function Settings({
  pages,
  first,
}: {
  pages: PageProps
  first: SectionId
}) {
  const [query, setQuery] = useState("")
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (matchMedia("(pointer: fine)").matches) search.current?.focus()
  }, [])
  useEffect(() => {
    if (first !== "account")
      document
        .getElementById(`settings-${first}`)
        ?.scrollIntoView({ block: "start" })
  }, [first])
  const found = findSections(query)
  return (
    <>
      {/* Offsets match the title row (h-14 md:h-16 below); settings.spec.ts checks they line up. */}
      <DialogClose className="absolute end-3 top-9 z-10 md:top-4" />
      <SettingsLayout>
        <SettingsHeader>
          <div className="flex h-14 shrink-0 items-center text-2xl md:h-16">
            <DialogTitle>Settings</DialogTitle>
          </div>
          <SettingsSearch
            ref={search}
            aria-label="Search settings"
            placeholder="Search…"
            value={query}
            onValueChange={(value) => setQuery(value)}
          />
        </SettingsHeader>
        <SettingsScroll>
          {found.length === 0 && (
            <SettingsEmpty>No settings found</SettingsEmpty>
          )}
          {found.map((section) => (
            <SettingsGroup
              key={section.id}
              id={`settings-${section.id}`}
              title={section.label}
            >
              {PAGES[section.id]({ ...pages, rows: section.settings })}
            </SettingsGroup>
          ))}
        </SettingsScroll>
      </SettingsLayout>
    </>
  )
}

function AccountGroup({ account, rows }: Rows & { account: Account }) {
  const signOut = useSignOut()
  return (
    <SettingsCard>
      {has(rows, "Name", "Email") && (
        <SettingsRow
          leading={
            <Avatar size="lg">
              <AvatarFallback>{initialsOf(account.name)}</AvatarFallback>
            </Avatar>
          }
          name={account.name}
          description={account.email}
        />
      )}
      {has(rows, "Sign out") && (
        <SettingsRow name="Sign out" description="End this session">
          <Button
            variant="outline"
            size="sm"
            data-agent-confirm={SIGN_OUT_CONFIRM}
            onClick={() =>
              void signOut().catch(() => toast.error("Couldn't sign out"))
            }
          >
            Sign out
          </Button>
        </SettingsRow>
      )}
    </SettingsCard>
  )
}

function AppearanceGroup({ rows }: Rows) {
  const [wrap, setWrap] = useCodeWrap()
  return (
    <SettingsCard>
      {has(rows, "Theme", "Dark theme") && (
        <SettingsRow name="Theme" description="Switch light and dark">
          <ThemeToggle />
        </SettingsRow>
      )}
      {has(rows, "Accent color") && (
        <SettingsRow
          name="Accent color"
          description="Send button, New Chat and selection"
          className="flex-col items-stretch"
        >
          <AccentPicker />
        </SettingsRow>
      )}
      {has(rows, "Wrap long code blocks") && (
        <SettingsField
          name="Wrap long code blocks"
          description="Wrap long lines instead of scrolling sideways"
        >
          <Switch checked={wrap} onCheckedChange={setWrap} />
        </SettingsField>
      )}
    </SettingsCard>
  )
}

const SAVE_AFTER_MS = 600

// The style row always shows, since it is what turns Custom instructions on.
function CustomizeGroup({ saved, rows }: Rows & { saved: Customize }) {
  const router = useRouter()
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
      <SettingsRow
        name="Customize Chat's response"
        description="Personalize how Chat responds to you"
      >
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
      {(style === "custom" || rows.length < CUSTOMIZE_ROWS) &&
        has(rows, "Custom instructions") && (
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
