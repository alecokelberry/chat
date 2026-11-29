import { fc, it } from "@fast-check/vitest"
import { wrapLanguageModel } from "ai"
import { MockLanguageModelV4 } from "ai/test"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

import { failWhenSilent, SilentModelError } from "@/lib/ai/silence"

// The silence limit through the AI SDK's own seam: a mock model wrapped
// with the middleware, as src/lib/ai wraps NVIDIA's, on fake timers, so
// a minute of silence takes no time.
const LIMIT = 30_000

type Part = { type: "text-delta"; id: string; delta: string }

/** A model whose call answers when `open` is called, with a stream the
 *  test writes to and ends, even after Stop, as a provider that's slow to
 *  notice the abort does. */
function controlledModel() {
  let open = () => {}
  let stream!: ReadableStreamDefaultController<Part>
  const opened = new Promise<void>((resolve) => (open = resolve))
  const model = new MockLanguageModelV4({
    doStream: async () => {
      await opened
      return {
        stream: new ReadableStream<Part>({
          start(controller) {
            stream = controller
          },
        }),
      }
    },
  })
  const word = (delta: string) =>
    stream.enqueue({ type: "text-delta", id: "1", delta })
  return { model, open, word, end: () => stream.close() }
}

function call(model: MockLanguageModelV4, abortSignal?: AbortSignal) {
  return wrapLanguageModel({
    model,
    middleware: failWhenSilent(LIMIT),
  }).doStream({ prompt: [], abortSignal })
}

/** Everything the stream sends until it ends. */
async function readAll(stream: ReadableStream<unknown>) {
  const parts: unknown[] = []
  for await (const part of stream) parts.push(part)
  return parts
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe("failWhenSilent", () => {
  test("fails a call that never answers once the limit passes", async () => {
    const { model } = controlledModel()
    const result = Promise.resolve(call(model)).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(LIMIT)
    expect(await result).toBeInstanceOf(SilentModelError)
  })

  test("keeps waiting while the limit hasn't passed", async () => {
    const { model, open } = controlledModel()
    const result = call(model)
    await vi.advanceTimersByTimeAsync(LIMIT - 1)
    open()
    await expect(result).resolves.toHaveProperty("stream")
  })

  test("raises no silence after Stop", async () => {
    const { model, open, end } = controlledModel()
    open()
    const stop = new AbortController()
    const { stream } = await call(model, stop.signal)
    const parts = readAll(stream)
    stop.abort()
    await vi.advanceTimersByTimeAsync(LIMIT * 2)
    end()
    expect(await parts).toEqual([])
  })

  /** A reply streamed word by word, each word after its pause, until a
   *  pause reaches the limit (the silence error ends it) or the words run
   *  out. What the person is sent, in order. */
  async function play(pauses: number[]) {
    const { model, open, word, end } = controlledModel()
    open()
    const { stream } = await call(model)
    const parts = readAll(stream)
    for (const [index, pause] of pauses.entries()) {
      await vi.advanceTimersByTimeAsync(pause)
      if (pause >= LIMIT) return parts
      word(`word ${index}`)
    }
    end()
    return parts
  }

  const words = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      expect.objectContaining({ delta: `word ${index}` })
    )

  /** A pause that doesn't end the reply: up to a millisecond short. */
  const shortPause = fc.oneof(
    fc.integer({ min: 0, max: LIMIT - 1 }),
    fc.integer({ min: LIMIT - 1000, max: LIMIT - 1 }),
    fc.constantFrom(0, 1, LIMIT - 1)
  )
  /** A pause that does: the limit exactly, one past it, up to minutes. */
  const longPause = fc.oneof(
    fc.integer({ min: LIMIT, max: 10 * 60_000 }),
    fc.integer({ min: LIMIT, max: LIMIT + 1000 }),
    fc.constantFrom(LIMIT, LIMIT + 1)
  )

  it.prop([fc.array(shortPause, { maxLength: 12 })])(
    "finishes with every word when no pause reaches the limit",
    async (pauses) => {
      expect(await play(pauses)).toEqual(words(pauses.length))
    }
  )

  it.prop([fc.array(shortPause, { maxLength: 12 }), longPause])(
    "ends at the first pause that reaches the limit, keeping the words before it",
    async (before, pause) => {
      const sent = await play([...before, pause])
      expect(sent.slice(0, -1)).toEqual(words(before.length))
      expect(sent.at(-1)).toEqual({
        type: "error",
        error: expect.any(SilentModelError),
      })
    }
  )
})
