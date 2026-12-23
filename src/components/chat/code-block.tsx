// A reply's code block, Streamdown's `code` override (reply.tsx): Copy in the header, code over 16 lines folds.
// Streamdown passes unused props to its scrolling body, so tabIndex, role and label there make long lines keyboard-scrollable (WCAG 2.1.1).
import { useState, type ComponentProps } from "react"
import { defaultComponents, useIsCodeFenceIncomplete } from "streamdown"

import { CopyAction } from "@/components/chat/message-action"
import { Button } from "@/components/ui/button"
import { CodeBlock, CodeBlockActions } from "@/components/ui/code-block"
import { MessageToolbar } from "@/components/ui/message-toolbar"

const FOLD_LINES = 16

function codeText(children: unknown): string {
  if (typeof children === "string") return children
  if (
    typeof children === "object" &&
    children !== null &&
    "props" in children &&
    typeof children.props === "object" &&
    children.props !== null &&
    "children" in children.props &&
    typeof children.props.children === "string"
  ) {
    return children.props.children
  }
  return ""
}

export function Code(props: ComponentProps<typeof defaultComponents.code>) {
  if (!("data-block" in props)) return <defaultComponents.code {...props} />
  return <Block {...props} />
}

function Block(props: ComponentProps<typeof defaultComponents.code>) {
  const code = codeText(props.children)
  const language = /language-(\S+)/.exec(props.className ?? "")?.[1] ?? "Code"
  const incomplete = useIsCodeFenceIncomplete()
  const [open, setOpen] = useState(false)
  const foldable =
    !incomplete && code.replace(/\n$/, "").split("\n").length > FOLD_LINES
  return (
    <CodeBlock data-folded={foldable && !open ? "" : undefined}>
      <defaultComponents.code
        {...props}
        tabIndex={0}
        role="region"
        aria-label={`${language} code`}
      />
      {code !== "" && (
        <CodeBlockActions>
          <MessageToolbar aria-label="Code actions" className="h-6">
            <CopyAction
              text={code.replace(/\n$/, "")}
              label="Copy code"
              size="edit"
              glyph="size-4"
            />
          </MessageToolbar>
        </CodeBlockActions>
      )}
      {foldable && <FoldToggle open={open} onToggle={() => setOpen(!open)} />}
    </CodeBlock>
  )
}

function FoldToggle({
  open,
  onToggle,
}: {
  open: boolean
  onToggle: () => void
}) {
  return (
    <div
      data-folded={open ? undefined : ""}
      className="relative flex h-9 items-center justify-center border-t border-border-strong data-folded:before:pointer-events-none data-folded:before:absolute data-folded:before:inset-x-0 data-folded:before:bottom-full data-folded:before:h-8 data-folded:before:bg-linear-to-t data-folded:before:from-popover data-folded:before:to-transparent"
    >
      <Button variant="ghost" size="sm" aria-expanded={open} onClick={onToggle}>
        {open ? "Show less" : "Show more"}
      </Button>
    </div>
  )
}
