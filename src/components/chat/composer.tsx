// The composer: Enter sends (on touch Return starts a new line and Send sends), Send becomes Stop while a reply streams.
// `/` at the start opens the model list; text that wraps moves to a row of its own until cleared.
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type MouseEvent,
  type Ref,
  type RefObject,
} from "react"
import { ArrowUpIcon, CheckIcon, SquareIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useCoarsePointer } from "@/components/ui/preferences"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  AttachButton,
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
import { cn } from "@/lib/utils"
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
  focusOnMount = false,
  busy = false,
  model,
  onModelChange,
  onSend,
  onStop,
}: {
  ref?: Ref<ComposerHandle>
  initialDraft?: ComposerDraft
  onDraft?: (started: boolean) => void
  isPrivate?: boolean
  focusOnMount?: boolean
  busy?: boolean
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
  const fieldRef = useCallback((el: HTMLTextAreaElement | null) => {
    field.current = el
    if (el)
      setEditor((current) =>
        current?.element === el ? current : textFieldAdapter(el)
      )
  }, [])
  const submitShortcut = useSubmitShortcut()
  const focusAtMount = useRef(focusOnMount)
  useEffect(() => {
    if (focusAtMount.current) field.current?.focus()
  }, [])

  const wrapped = useWrapped(field, text)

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

  function send() {
    if (!ready || busy || !online) return
    onSend(message, attachments.parts)
    setText("")
    attachments.clear()
  }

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
          data-private={isPrivate}
          className="relative flex flex-col rounded-composer border border-border-strong bg-surface p-3 focus-within:border-input data-[private=true]:border-dashed keyboard:focus-within:ring-2 keyboard:focus-within:ring-ring"
          onSubmit={(event) => {
            event.preventDefault()
            send()
          }}
        >
          <AttachmentTiles attachments={attachments} />
          <div
            className={cn(
              "flex items-end gap-x-1",
              wrapped && "flex-wrap gap-y-2"
            )}
          >
            <AttachButton controller={attachments.controller} />
            <Textarea
              className={cn(
                "min-w-0 flex-1",
                wrapped && "order-first basis-full"
              )}
              ref={fieldRef}
              aria-label="Message"
              placeholder="Ask anything…"
              rows={1}
              autoResize
              submitShortcut={submitShortcut}
              value={text}
              onValueChange={setText}
            />
            <div className={cn("flex", wrapped && "ms-auto")}>
              <ModelPicker value={model} onValueChange={onModelChange} />
            </div>
            <SendOrStop
              busy={busy}
              ready={ready}
              online={online}
              onStop={onStop}
            />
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

/** A tap on Send or Stop leaves focus in the field, so iOS keeps its keyboard up: dropping it resizes the page between the
 *  finger going down and the click, which then lands where the button was (#477). Keyboard focus still reaches them. */
const keepFieldFocus = (event: MouseEvent) => event.preventDefault()

function SendOrStop({
  busy,
  ready,
  online,
  onStop,
}: {
  busy: boolean
  ready: boolean
  online: boolean
  onStop?: () => Promise<void> | void
}) {
  return busy ? (
    <Tooltip type="label">
      <TooltipTrigger
        render={
          <Button
            variant="stop"
            size="circle"
            onMouseDown={keepFieldFocus}
            onClick={onStop}
          />
        }
      >
        <SquareIcon fill="currentColor" />
      </TooltipTrigger>
      <TooltipContent>Stop</TooltipContent>
    </Tooltip>
  ) : (
    <Tooltip type="label">
      <TooltipTrigger
        render={
          <Button
            type="submit"
            variant="send"
            size="circle"
            disabled={!ready || !online}
            // Stays focusable so its tooltip reaches keyboards (ui-sdk Tooltip docs, Disabled buttons).
            focusableWhenDisabled
            onMouseDown={keepFieldFocus}
            data-agent-confirm="Sends this message to the model"
          />
        }
      >
        <ArrowUpIcon />
      </TooltipTrigger>
      <TooltipContent>Send</TooltipContent>
    </Tooltip>
  )
}

function useWrapped(
  field: RefObject<HTMLTextAreaElement | null>,
  text: string
) {
  const [wrapped, setWrapped] = useState(false)
  if (wrapped && text === "") setWrapped(false)
  useEffect(() => {
    const el = field.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      if (el.offsetHeight > 40) setWrapped(true)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [field])
  return wrapped
}
