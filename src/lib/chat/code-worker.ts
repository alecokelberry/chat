// The Web Worker that highlights code (createWorkerCodePlugin in code-worker-client.ts): one plugin of its own, answering each request
// with its tokens. Runs apart from the page, so compiling a grammar for the first time never blocks a tap.
import { createCodePlugin } from "@/lib/chat/code-plugin"
import type { WorkerReply, WorkerRequest } from "@/lib/chat/code-worker-client"
import type { WorkerResult } from "@/lib/chat/code-languages"

const withoutState = ({ bg, fg, rootStyle, tokens }: WorkerResult) => ({
  bg,
  fg,
  rootStyle,
  tokens,
})

let plugin: ReturnType<typeof createCodePlugin> | undefined

addEventListener("message", ({ data }: MessageEvent<WorkerRequest>) => {
  const { id, code, language, isIncomplete, themes } = data
  plugin ??= createCodePlugin({ themes })
  const reply = (message: WorkerReply) => postMessage(message)
  try {
    const now = plugin.highlight(
      { code, language, themes, isIncomplete },
      (result) => reply({ id, result: withoutState(result) })
    )
    if (now) reply({ id, result: withoutState(now) })
  } catch (error) {
    reply({ id, error: String(error) })
  }
})
