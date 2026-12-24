// The Library's image viewer and document reader, full screen. Images sit in ui-sdk's Carousel: native scroll snap pages them under the finger, with its own arrow keys and Previous/Next.
// A top bar holds Download, Open chat and Close.
import { useEffect, useState, type ReactNode } from "react"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport,
} from "@/components/ui/carousel"
import { Link } from "@tanstack/react-router"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  EllipsisIcon,
  XIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { ChatIcon } from "@/components/ui/chat-icons"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  downloadName,
  fileUrl,
  type LibraryItem,
} from "@/lib/chat/library-items"

/**
 * In the installed iOS app a link with `download` opens a save screen with no way out but quitting the app (WebKit bug 236943), so there Download goes through the share sheet (Save Image, Save to Files). The browser keeps the plain link.
 */
async function saveInApp(
  event: React.MouseEvent,
  item: Parameters<typeof fileUrl>[0]
) {
  if (!window.matchMedia("(display-mode: standalone)").matches) return
  event.preventDefault()
  try {
    const blob = await (await fetch(fileUrl(item))).blob()
    const file = new File([blob], downloadName(item), { type: blob.type })
    if (!("canShare" in navigator) || !navigator.canShare({ files: [file] }))
      throw new Error("No sharing")
    await navigator.share({ files: [file] })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return
    console.error("Couldn't save the file", error)
    toast.error("Couldn't save the file")
  }
}

function BarAction({
  label,
  render,
  children,
}: {
  label: string
  render: React.ReactElement
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={render} aria-label={label}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function Bar({
  item,
  children,
  onClose,
}: {
  item: LibraryItem
  children: ReactNode
  onClose: () => void
}) {
  return (
    <div className="flex h-14 shrink-0 items-center gap-3 px-4">
      <DialogTitle className="flex min-w-0 flex-1">{children}</DialogTitle>
      <BarAction
        label="Download"
        render={
          <Button
            size="header"
            render={
              <a
                href={fileUrl(item)}
                download={downloadName(item)}
                onClick={(event) => void saveInApp(event, item)}
                aria-label="Download"
              />
            }
          />
        }
      >
        <DownloadIcon aria-hidden />
      </BarAction>
      <BarAction
        label="Open chat"
        render={
          <Button
            size="header"
            render={<Link to="/c/$id" params={{ id: item.chatId }} />}
          />
        }
      >
        <ChatIcon aria-hidden />
      </BarAction>
      <BarAction
        label="Close"
        render={<Button size="header" onClick={onClose} />}
      >
        <XIcon aria-hidden />
      </BarAction>
    </div>
  )
}

export function LibraryViewer({
  images,
  at,
  onAt,
  onClose,
}: {
  images: LibraryItem[]
  at: number | null
  onAt: (at: number) => void
  onClose: () => void
}) {
  const item = at === null ? undefined : images[at]
  const many = images.length > 1
  return (
    <Dialog
      presentation="dialog"
      open={item !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent full initialFocus="[data-slot=carousel-viewport]">
        {item !== undefined && at !== null && (
          <>
            <Bar item={item} onClose={onClose}>
              <span className="truncate text-sm font-medium">{item.name}</span>
              <span className="shrink-0 text-sm font-medium whitespace-pre text-muted-foreground tabular-nums">
                {` · ${at + 1} / ${images.length}`}
              </span>
            </Bar>
            <Carousel
              aria-label="Images"
              page={at + 1}
              onPageChange={(page) => onAt(page - 1)}
              className="relative flex min-h-0 flex-1 flex-col"
            >
              <CarouselViewport className="min-h-0 flex-1">
                <CarouselContent className="h-full">
                  {images.map((image, index) => (
                    <CarouselItem key={image.seq} className="h-full basis-full">
                      <div className="flex size-full items-center justify-center px-4 pb-4 md:px-16">
                        {Math.abs(index - at) <= 1 && (
                          <img
                            src={fileUrl(image)}
                            alt={image.name}
                            draggable={false}
                            className="max-h-full max-w-full object-contain select-none"
                          />
                        )}
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
              </CarouselViewport>
              {many && (
                <>
                  <CarouselPrevious
                    render={<Button variant="glass" size="circle" />}
                    aria-label="Previous image"
                    className="absolute start-4 top-1/2 -translate-y-1/2"
                  >
                    <ChevronLeftIcon aria-hidden />
                  </CarouselPrevious>
                  <CarouselNext
                    render={<Button variant="glass" size="circle" />}
                    aria-label="Next image"
                    className="absolute end-4 top-1/2 -translate-y-1/2"
                  >
                    <ChevronRightIcon aria-hidden />
                  </CarouselNext>
                </>
              )}
            </Carousel>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

type Text =
  | { state: "loading" }
  | { state: "done"; text: string }
  | { state: "failed" }

export function DocumentReader({
  item,
  onClose,
}: {
  item: LibraryItem | null
  onClose: () => void
}) {
  return (
    <Dialog
      presentation="dialog"
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent full>
        {item !== null && (
          <>
            <Bar item={item} onClose={onClose}>
              <span className="truncate text-sm font-medium">{item.name}</span>
            </Bar>
            <DocumentText key={item.seq} item={item} />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function DocumentText({ item }: { item: LibraryItem }) {
  const [text, setText] = useState<Text>({ state: "loading" })
  useEffect(() => {
    const controller = new AbortController()
    fetch(fileUrl(item), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.text()
      })
      .then(
        (loaded) => setText({ state: "done", text: loaded }),
        (error: unknown) => {
          if (controller.signal.aborted) return
          console.error("Couldn't open the document", error)
          setText({ state: "failed" })
        }
      )
    return () => controller.abort()
  }, [item])
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
      {text.state === "loading" ? (
        <div className="flex justify-center pt-12">
          <Spinner />
          <span className="sr-only">Opening {item.name}</span>
        </div>
      ) : text.state === "failed" ? (
        <p className="pt-12 text-center text-sm text-muted-foreground">
          This file couldn’t be opened. Try again, or open its chat.
        </p>
      ) : (
        <pre
          dir="auto"
          className="mx-auto max-w-composer font-sans text-sm break-words whitespace-pre-wrap"
        >
          {text.text}
        </pre>
      )}
    </div>
  )
}

export function FileActions({
  item,
  variant = "ghost",
  className,
}: {
  item: LibraryItem
  variant?: "ghost" | "overlay"
  className?: string
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant={variant}
            size="header"
            aria-label={`Actions for ${item.name}`}
            className={className}
          />
        }
      >
        <EllipsisIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          render={
            <a
              href={fileUrl(item)}
              download={downloadName(item)}
              onClick={(event) => void saveInApp(event, item)}
              aria-label="Download"
            />
          }
        >
          <DownloadIcon aria-hidden />
          Download
        </DropdownMenuItem>
        <DropdownMenuItem
          render={<Link to="/c/$id" params={{ id: item.chatId }} />}
        >
          <ChatIcon aria-hidden />
          Open chat
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
