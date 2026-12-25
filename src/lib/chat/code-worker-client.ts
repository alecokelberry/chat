// The code plugin the page uses (reply.tsx): the highlighting runs in a Web Worker (code-worker.ts), so a grammar's one-time
// compile never freezes the page. Without a Worker, or if it fails to start (a CSP, an old browser), the engine
// (code-plugin.ts) loads here instead and highlights on the page.
import type { CodeHighlighterPlugin } from "streamdown"

import {
  cached,
  remember,
  resolve,
  supported,
  supportedLanguages,
  type Themes,
  type WorkerResult,
} from "@/lib/chat/code-languages"

// What the worker sends back: tokens only (a grammar state is a class, which a message would strip anyway).
export type WorkerReply =
  | { id: number; result: WorkerResult }
  | { id: number; error: string }

export type WorkerRequest = {
  id: number
  code: string
  language: string
  isIncomplete: boolean
  themes: Themes
}

type Job = {
  key: string
  code: string
  isIncomplete: boolean
  language: string
  callback: ((result: WorkerResult) => void) | undefined
}

export function createWorkerCodePlugin(options: {
  themes: Themes
  start: () => Worker
}): CodeHighlighterPlugin {
  const { themes } = options
  // Started by the first request (the idle warm-up or a block), not with the page: its download isn't first-load work.
  let worker: Worker | undefined
  let started = false
  let nextId = 0
  const pending = new Map<number, Job>()
  // The engine, loaded only when there is no worker to do the job.
  const engine = () =>
    import("@/lib/chat/code-plugin").then((m) => m.createCodePlugin({ themes }))
  function onPage({ code, language, isIncomplete, callback }: Job) {
    void engine().then((plugin) => {
      const now = plugin.highlight(
        { code, language, themes, isIncomplete },
        callback
      )
      if (now) callback?.(now)
    })
  }
  // A worker that fails hands everything waiting, and all later blocks, to the page.
  function giveUp() {
    worker?.terminate()
    worker = undefined
    for (const job of pending.values()) onPage(job)
    pending.clear()
  }
  function start() {
    started = true
    try {
      worker = options.start()
    } catch {
      return
    }
    worker.onerror = giveUp
    worker.onmessageerror = giveUp
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      const job = pending.get(data.id)
      if (job === undefined) return
      pending.delete(data.id)
      if ("error" in data) {
        console.error("[code] Failed to highlight code:", data.error)
        return
      }
      if (!job.isIncomplete) remember(job.key, job.code, data.result)
      job.callback?.(data.result)
    }
  }
  return {
    name: "shiki",
    type: "code-highlighter",
    supportsLanguage: (language) => supported(resolve(language)),
    getSupportedLanguages: supportedLanguages,
    getThemes: () => themes,
    highlight({ code, language, isIncomplete = false }, callback) {
      const id = supported(resolve(language)) ? resolve(language) : "text"
      const key = `${id}:${themes[0]}:${themes[1]}\n${code}`
      const hit = cached(key)
      if (hit) return hit
      const job = { key, code, isIncomplete, language, callback }
      if (!started) start()
      if (worker === undefined) {
        onPage(job)
        return null
      }
      const request: WorkerRequest = {
        id: nextId++,
        code,
        language,
        isIncomplete,
        themes,
      }
      pending.set(request.id, job)
      worker.postMessage(request)
      return null
    },
  }
}
