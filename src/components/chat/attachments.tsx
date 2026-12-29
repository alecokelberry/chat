// The composer's attachments and a question's images and documents (rules: src/lib/chat/attachments.ts).
// Files come from the picker, paste or a page-wide drop and show as tiles until ready; a toast says why one is turned away.
import { useEffect, useRef, useState } from "react"
import {
  CameraIcon,
  FileIcon,
  ImageIcon,
  ImageOffIcon,
  PlusIcon,
  XIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { DocumentAttachment } from "@/components/ui/attachment"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  createFileInputController,
  FileInput,
  FileInputDropOverlay,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
} from "@/components/ui/file-input"
import { ImageViewer } from "@/components/ui/image-viewer"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  ACCEPT,
  AttachmentError,
  NoTextError,
  attachmentPart,
  isImageFile,
  type AttachmentPart,
  MAX_FILE_BYTES,
  MAX_FILES,
} from "@/lib/chat/attachments"
import { keepFocus } from "@/lib/utils"
import {
  documentKind,
  type Attachment,
  type DocumentData,
  type ImageAttachment,
} from "@/lib/chat/documents"

type FileRejection = Parameters<
  NonNullable<React.ComponentProps<typeof FileInput>["onReject"]>
>[0][number]

type RejectReason = FileRejection["reasons"][number]

const REASONS: Partial<Record<RejectReason, string>> = {
  "file-type": "Only images, PDFs and text files can be attached",
  "file-too-large": `Files can be up to ${MAX_FILE_BYTES / 1_000_000} MB`,
  "too-many-files": `Up to ${MAX_FILES} files a message`,
}

function reasonFor({ file, reasons: [reason] }: FileRejection) {
  const words =
    (reason === undefined ? undefined : REASONS[reason]) ?? "Can't attach it"
  return reason === "too-many-files" ? words : `${file.name}: ${words}`
}

const standIn = (part: AttachmentPart) =>
  part.type === "file"
    ? new File([], part.filename ?? "image.jpg", { type: part.mediaType })
    : new File([], part.data.name, { type: part.data.mediaType })

export function useAttachments(
  initial: readonly AttachmentPart[] = [],
  unread: readonly File[] = []
) {
  const [seed] = useState(() =>
    initial.map((part) => [standIn(part), part] as const)
  )
  const [files, setFiles] = useState(() => [
    ...seed.map(([file]) => file),
    ...unread,
  ])
  const [ready, setReady] = useState(() => new Map<File, AttachmentPart>(seed))
  const [empty, setEmpty] = useState(() => new Set<File>())
  const [controller] = useState(createFileInputController)

  const attached = useRef(files)

  function keep(value: File[]) {
    attached.current = value
    setFiles(value)
    setReady(
      (parts) => new Map([...parts].filter(([file]) => value.includes(file)))
    )
    setEmpty(
      (files) => new Set([...files].filter((file) => value.includes(file)))
    )
  }

  function prepare(file: File) {
    attachmentPart(file).then(
      (part) => {
        if (attached.current.includes(file))
          setReady((parts) => new Map(parts).set(file, part))
      },
      (error: unknown) => {
        if (!attached.current.includes(file)) return
        if (error instanceof NoTextError) {
          setEmpty((files) => new Set(files).add(file))
          return
        }
        keep(attached.current.filter((other) => other !== file))
        toast.error(
          error instanceof AttachmentError ? error.message : "Can't attach it"
        )
      }
    )
  }

  // Files carried in unread (a draft moved between pages) are read once here.
  const [read] = useState(() => new Set<File>())
  useEffect(() => {
    unread.forEach((file) => {
      if (read.has(file)) return
      read.add(file)
      prepare(file)
    })
  })

  const parts = files.flatMap((file) => ready.get(file) ?? [])
  return {
    controller,
    files,
    parts,
    waiting: parts.length < files.length,
    clear: () => keep([]),
    onValueChange: (value: File[], details: { added: readonly File[] }) => {
      keep(value)
      details.added.forEach(prepare)
    },
    onReject: (rejected: readonly FileRejection[]) => {
      const reasons = new Set(rejected.map(reasonFor))
      reasons.forEach((reason) => toast.error(reason))
    },
    hasImages: files.some(isImageFile),
    partFor: (file: File) => ready.get(file),
    hasNoText: (file: File) => empty.has(file),
    noTextFile: files.find((file) => empty.has(file)),
  }
}

export type Attachments = ReturnType<typeof useAttachments>

export function AttachmentsInput({
  attachments,
  pasteInto,
  label = "Attachments",
  children,
}: {
  attachments: Attachments
  pasteInto?: () => HTMLElement | null
  label?: string
  children: React.ReactNode
}) {
  return (
    <FileInput
      // A labelled group: aria-label alone isn't allowed on a plain div.
      role="group"
      aria-label={label}
      multiple
      accept={ACCEPT}
      maxFiles={MAX_FILES}
      maxSize={MAX_FILE_BYTES}
      value={attachments.files}
      onValueChange={attachments.onValueChange}
      onReject={attachments.onReject}
      controller={attachments.controller}
    >
      {children}
      {pasteInto && (
        <FileInputDropOverlay pasteTarget={pasteInto}>
          Drop to attach
        </FileInputDropOverlay>
      )}
    </FileInput>
  )
}

export function AttachButton({
  controller,
}: {
  controller: Attachments["controller"]
}) {
  return (
    <Tooltip type="label">
      <TooltipTrigger
        render={
          <Button
            size="circle"
            aria-label="Attach"
            onClick={() => controller.open()}
          />
        }
      >
        <PlusIcon className="size-icon" />
      </TooltipTrigger>
      <TooltipContent>Attach</TooltipContent>
    </Tooltip>
  )
}

/** The phone's + : a small menu of Camera, Photos and Files, each opening its own system picker at once. Each picker is a
 *  hidden input of its own (the file input's one picker can't ask for the camera or only photos); what it returns goes
 *  through the same checks as a drop. A computer keeps AttachButton, which opens the one picker with no menu. */
export function AttachMenu({
  controller,
  className,
}: {
  controller: Attachments["controller"]
  className?: string
}) {
  const camera = useRef<HTMLInputElement>(null)
  const photos = useRef<HTMLInputElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const pickers = [
    { ref: camera, label: "Camera", icon: CameraIcon, accept: "image/*" },
    { ref: photos, label: "Photos", icon: ImageIcon, accept: "image/*" },
    { ref: files, label: "Files", icon: FileIcon, accept: ACCEPT.join(",") },
  ]
  return (
    <>
      <DropdownMenu presentation="popover">
        <DropdownMenuTrigger
          render={
            <Button
              size="circle"
              aria-label="Attach"
              className={className}
              onMouseDown={keepFocus}
            />
          }
        >
          <PlusIcon className="size-icon" />
        </DropdownMenuTrigger>
        {/* sideOffset clears the composer's own padding (13px at most), since + sits inside the form, not at its edge. */}
        <DropdownMenuContent
          side="top"
          align="start"
          sideOffset={16}
          className="data-[presentation=popover]:w-44"
        >
          {pickers.map(({ ref, label, icon: Icon }) => (
            <DropdownMenuItem key={label} onClick={() => ref.current?.click()}>
              <Icon aria-hidden />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {pickers.map(({ ref, label, accept }) => (
        // oxlint-disable-next-line ui/no-bare-field -- a hidden picker the menu opens, not a field: the composer's own FileInput is what agents see. ui-sdk's FileInput has one picker per input, and a second FileInput per kind shows agents unlabeled inputs
        <input
          key={label}
          ref={ref}
          type="file"
          hidden
          tabIndex={-1}
          accept={accept}
          capture={label === "Camera" ? "environment" : undefined}
          multiple={label !== "Camera"}
          onChange={(event) => {
            const input = event.currentTarget
            if (input.files !== null && input.files.length > 0)
              controller.addFiles(input.files)
            input.value = ""
          }}
        />
      ))}
    </>
  )
}

export function AttachmentTiles({
  attachments,
  align,
}: {
  attachments: Attachments
  align?: "start" | "end"
}) {
  if (attachments.files.length === 0) return null
  return (
    <FileInputList aria-label="Attached files" className="w-full" align={align}>
      <FileInputItem>
        {({ file }) => {
          const part = attachments.partFor(file)
          return (
            <>
              {attachments.hasNoText(file) ? (
                <DocumentAttachment name={file.name} kind="No text found" />
              ) : part === undefined ? (
                <Spinner />
              ) : part.type === "file" ? (
                <img src={part.url} alt={file.name} />
              ) : (
                <DocumentAttachment name={file.name} kind={kindOf(part.data)} />
              )}
              <FileInputItemRemove>
                <XIcon aria-hidden />
              </FileInputItemRemove>
            </>
          )
        }}
      </FileInputItem>
    </FileInputList>
  )
}

export function QuestionAttachments({
  attachments,
}: {
  attachments: Attachment[]
}) {
  const [open, setOpen] = useState<ImageAttachment | null>(null)
  const images = attachments.filter((a) => a.kind === "image")
  const documents = attachments.filter((a) => a.kind === "document")
  if (attachments.length === 0) return null
  return (
    <>
      <ul
        aria-label="Attached files"
        className="flex flex-wrap items-end justify-end gap-2"
      >
        {images.map((image, index) => (
          <li key={`${index}-${image.name}`}>
            <Button
              variant="outline"
              size="thumbnail"
              aria-label={`View ${image.name}`}
              onClick={() => setOpen(image)}
            >
              <Thumbnail url={image.part.url} />
            </Button>
          </li>
        ))}
        {documents.map((document, index) => (
          <li key={`${index}-${document.name}`}>
            <DocumentAttachment name={document.name} kind={kindOf(document)} />
          </li>
        ))}
      </ul>
      <ImageViewer
        image={open && { url: open.part.url, name: open.name }}
        onClose={() => setOpen(null)}
      />
    </>
  )
}

function Thumbnail({ url }: { url: string }) {
  const [broken, setBroken] = useState(false)
  return broken ? (
    <ImageOffIcon aria-hidden />
  ) : (
    <img src={url} alt="" onError={() => setBroken(true)} />
  )
}

/** Under the composer when images would go to a model that can't see them: Send waits until one tap switches to `to`.
 *  The status region is always mounted and empty until then, since screen readers often skip a live region that arrives filled. */
export function CantSeeImages({
  blind,
  model,
  to,
  onSwitch,
}: {
  blind: boolean
  model: string
  to: string
  onSwitch: () => void
}) {
  const line = `${model} can't see images`
  return (
    <>
      <p role="status" className="sr-only">
        {blind ? line : ""}
      </p>
      {blind && (
        <p className="flex items-center justify-center gap-2 pt-2 text-sm text-muted-foreground">
          <span aria-hidden>{line}</span>
          <Button variant="outline" size="sm" onClick={onSwitch}>
            {`Switch to ${to}`}
          </Button>
        </p>
      )}
    </>
  )
}

const kindOf = (document: Pick<DocumentData, "mediaType">) =>
  documentKind(document) === "pdf" ? "PDF" : "Text"
