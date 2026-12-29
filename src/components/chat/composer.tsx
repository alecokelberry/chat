// The composer: Enter sends (on touch Return starts a new line and Send sends), Send becomes Stop while a reply streams.
// `/` at the start opens the model list. Two rows: the text, then + and the model on the left, Send on the right. On a phone an
// empty, unfocused box rests as one row (+, the text, Send) and grows to the two rows once focused or holding text or files (`resting`, app.css).
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react"
import { ArrowUpIcon, CheckIcon, SquareIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useCoarsePointer } from "@/components/ui/preferences"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  AttachButton,
  AttachMenu,
  CantSeeImages,
  AttachmentsInput,
  AttachmentTiles,
  useAttachments,
} from "@/components/chat/attachments"
import { ModelPicker } from "@/components/chat/model-picker"
import {
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuEmpty,
  TriggerMenuItem,
  TriggerMenuList,
  TriggerMenuStatus,
  textFieldAdapter,
  type TextEditorAdapter,
} from "@/components/ui/trigger-menu"
import { usePhone } from "@/lib/media"
import { keepFocus } from "@/lib/utils"
import { DEFAULT_MODEL, MODELS, modelOf, type ModelKey } from "@/lib/ai/models"
import type { AttachmentPart } from "@/lib/chat/attachments"

function useSubmitShortcut() {
  return useCoarsePointer() ? undefined : "enter"
}

/** What's in the composer and not yet sent: its text and the files that are ready. */
/** Ready files carry their parts; files still being read carry the File and are read again. */
export type ComposerDraft = {
  text: string
  files: AttachmentPart[]
  pending: File[]
}

const EMPTY: ComposerDraft = { text: "", files: [], pending: [] }

export type ComposerHandle = {
  fill: (text: string) => void
  draft: () => ComposerDraft
}

export function Composer({
  ref,
  initialDraft,
  onDraft,
  isPrivate,
  tools,
  focusOnMount = false,
  busy = false,
  connecting = false,
  model,
  onModelChange,
  onSend,
  onStop,
}: {
  ref?: Ref<ComposerHandle>
  initialDraft?: ComposerDraft
  onDraft?: (started: boolean) => void
  isPrivate?: boolean
  /** Extra controls in the tool row after the model (a new chat's Private toggle). */
  tools?: ReactNode
  focusOnMount?: boolean
  busy?: boolean
  /** Its chat's socket isn't up yet: a press of Send is held (the words stay in the box) and goes the moment it is. */
  connecting?: boolean
  model: ModelKey
  onModelChange: (model: ModelKey) => void
  onSend: (text: string, files: AttachmentPart[]) => void
  onStop?: () => Promise<void> | void
}) {
  const { text, setText, attachments } = useDraft(initialDraft)
  const message = text.trim()
  const field = useRef<HTMLTextAreaElement>(null)
  const [editor, setEditor] = useState<TextEditorAdapter>()
  const [pill, setPill] = useState<HTMLFormElement | null>(null)
  // Kept: the compiler skips Composer (default values in a destructured assignment).
  const fieldRef = useCallback((el: HTMLTextAreaElement | null) => {
    field.current = el
    if (el)
      setEditor((current) =>
        current?.element === el ? current : textFieldAdapter(el)
      )
  }, [])
  const phone = usePhone()
  const submitShortcut = useSubmitShortcut()
  const focusAtMount = useRef(focusOnMount)
  useEffect(() => {
    if (focusAtMount.current) field.current?.focus()
  }, [])

  useImperativeHandle(ref, () => ({
    fill(next) {
      setText(next)
      field.current?.focus()
    },
    draft: () => ({
      text,
      files: attachments.parts,
      pending: attachments.files.filter((file) => !attachments.partFor(file)),
    }),
  }))
  const empty = message === "" && attachments.files.length === 0
  const chosen = modelOf(model)
  const blind = attachments.hasImages && !chosen.seesImages
  useEffect(() => onDraft?.(!empty), [onDraft, empty])
  const online = useOnline()
  const ready = !empty && !attachments.waiting && !blind

  const [queued, setQueued] = useState(false)
  // The no-text file Enter has already explained, so a repeat press adds no second toast.
  const told = useRef<File>(undefined)
  function go() {
    onSend(message, attachments.parts)
    setText("")
    attachments.clear()
  }
  const fire = useEffectEvent(go)
  function send() {
    const noText = attachments.noTextFile
    if (noText !== undefined && noText !== told.current && !busy && online) {
      told.current = noText
      toast.error(`${noText.name} has no text to read. Remove it to send.`)
    }
    if (!ready || busy || !online || queued) return
    if (connecting) setQueued(true)
    else go()
  }
  // A press made before the socket is up goes by itself once it is, with what the box holds then; emptying the box cancels it.
  useEffect(() => {
    if (!queued) return
    if (!ready || busy || !online) {
      // oxlint-disable-next-line react/set-state-in-effect -- the wait ends with the box emptied
      setQueued(false)
    } else if (!connecting) {
      setQueued(false)
      fire()
    }
  }, [queued, connecting, ready, busy, online])

  return (
    <AttachmentsInput attachments={attachments} pasteInto={() => field.current}>
      <TriggerMenu<ModelKey>
        editor={editor}
        triggers={[
          {
            char: "/",
            boundary: "start",
            type: "model",
            insert: () => "",
          },
        ]}
        onSelect={onModelChange}
      >
        <form
          ref={setPill}
          data-toast-avoid
          data-private={isPrivate}
          data-resting={empty ? "" : undefined}
          className="relative flex flex-col rounded-composer border border-border-strong bg-surface p-3 focus-within:border-input data-[private=true]:border-dashed data-[private=true]:border-muted-foreground max-md:resting:flex-row max-md:resting:items-center max-md:resting:p-2 keyboard:focus-within:ring-2 keyboard:focus-within:ring-ring"
          onSubmit={(event) => {
            event.preventDefault()
            send()
          }}
        >
          <AttachmentTiles attachments={attachments} />
          <Textarea
            className="min-w-0"
            ref={fieldRef}
            aria-label="Message"
            placeholder="Ask anything…"
            rows={1}
            autoResize
            submitShortcut={submitShortcut}
            value={text}
            onValueChange={setText}
          />
          <div className="flex items-center gap-x-1 max-md:resting-in:contents">
            {phone === true ? (
              <AttachMenu
                controller={attachments.controller}
                className="max-md:resting-in:order-first"
              />
            ) : (
              <AttachButton controller={attachments.controller} />
            )}
            <ModelPicker
              value={model}
              onValueChange={onModelChange}
              className="max-md:resting-in:hidden"
            />
            {tools}
            <div className="ms-auto max-md:resting-in:order-last">
              <SendOrStop
                busy={busy}
                ready={ready}
                online={online}
                queued={queued}
                onStop={onStop}
              />
            </div>
          </div>
          <OfflineLine offline={!online} />
        </form>
        <div className="sr-only">
          <TriggerMenuStatus />
        </div>
        <TriggerMenuContent anchor={pill}>
          <TriggerMenuEmpty>No model matches</TriggerMenuEmpty>
          <TriggerMenuList>
            {MODELS.map((m) => (
              <TriggerMenuItem<ModelKey>
                key={m.key}
                value={m.key}
                label={m.name}
                keywords={[m.fullName]}
              >
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                <span className="text-xs text-muted-foreground">
                  {m.fullName}
                </span>
                {m.key === model && <CheckIcon aria-hidden />}
              </TriggerMenuItem>
            ))}
          </TriggerMenuList>
        </TriggerMenuContent>
      </TriggerMenu>
      <CantSeeImages
        blind={blind}
        model={chosen.name}
        to={modelOf(DEFAULT_MODEL).name}
        onSwitch={() => onModelChange(DEFAULT_MODEL)}
      />
    </AttachmentsInput>
  )
}

function useDraft(initial: ComposerDraft = EMPTY) {
  const [text, setText] = useState(initial.text)
  const attachments = useAttachments(initial.files, initial.pending)
  return { text, setText, attachments }
}

/** Whether the browser is online, from its events alone: iOS can report `navigator.onLine` false on a page that loaded fine. */
function useOnline() {
  const [online, setOnline] = useState(true)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    addEventListener("online", on)
    addEventListener("offline", off)
    return () => {
      removeEventListener("online", on)
      removeEventListener("offline", off)
    }
  }, [])
  return online
}

/** Above the pill while offline. Always mounted and empty until then, since screen readers often skip a live region that arrives filled. */
function OfflineLine({ offline }: { offline: boolean }) {
  const line = "Offline. Reconnecting…"
  return (
    <>
      <p role="status" className="sr-only">
        {offline ? line : ""}
      </p>
      {offline && (
        <p
          aria-hidden
          className="absolute inset-x-0 bottom-full pb-1.5 text-center text-sm text-muted-foreground"
        >
          {line}
        </p>
      )}
    </>
  )
}

// A tap on Send or Stop leaves focus in the field, so iOS keeps its keyboard up: dropping it resizes the page between the
// finger going down and the click, which then lands where the button was (#477).
function SendOrStop({
  busy,
  ready,
  online,
  queued,
  onStop,
}: {
  busy: boolean
  ready: boolean
  online: boolean
  queued: boolean
  onStop?: () => Promise<void> | void
}) {
  // Keyed: one shared <button> would turn into a submit button mid-click and send what Stop just took back.
  return busy ? (
    <Tooltip key="stop" type="label">
      <TooltipTrigger
        render={
          <Button
            variant="stop"
            size="circle"
            onMouseDown={keepFocus}
            onClick={onStop}
          />
        }
      >
        <SquareIcon fill="currentColor" />
      </TooltipTrigger>
      <TooltipContent>Stop</TooltipContent>
    </Tooltip>
  ) : (
    <Tooltip key="send" type="label">
      <TooltipTrigger
        render={
          <Button
            type="submit"
            variant="send"
            size="circle"
            disabled={!ready || !online}
            // Stays focusable so its tooltip reaches keyboards (ui-sdk Tooltip docs, Disabled buttons).
            focusableWhenDisabled
            onMouseDown={keepFocus}
            data-agent-confirm="Sends this message to the model"
          />
        }
      >
        {queued ? <Spinner /> : <ArrowUpIcon />}
      </TooltipTrigger>
      <TooltipContent>{queued ? "Sending…" : "Send"}</TooltipContent>
    </Tooltip>
  )
}
