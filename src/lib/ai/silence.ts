// Model middleware that ends a reply once NVIDIA sends nothing for a while: the AI SDK's own timeouts
// don't cover a request NVIDIA holds without sending headers, and end the reply as if Stop were pressed.
// Each piece restarts the timer; on expiry the call fails with SilentModelError, which the SDK doesn't retry.
import type { LanguageModelMiddleware } from "ai"

export class SilentModelError extends Error {
  override name = "SilentModelError"
  constructor(ms: number) {
    super(`The model sent nothing for ${ms / 1000} s`)
  }
}

export function failWhenSilent(ms: number): LanguageModelMiddleware {
  return {
    specificationVersion: "v4",
    wrapStream: async ({ params, model }) => {
      const quiet = new AbortController()
      const abortSignal =
        params.abortSignal === undefined
          ? quiet.signal
          : AbortSignal.any([params.abortSignal, quiet.signal])
      let timer: ReturnType<typeof setTimeout> | undefined
      let onSilence: (error: SilentModelError) => void = () => {}
      const watch = () => {
        clearTimeout(timer)
        if (abortSignal.aborted) return
        timer = setTimeout(() => {
          const error = new SilentModelError(ms)
          quiet.abort(error)
          onSilence(error)
        }, ms)
      }
      // Stryker disable BooleanLiteral,ObjectLiteral: an abort event fires once anyway, so `once` changes nothing a test can see
      abortSignal.addEventListener("abort", () => clearTimeout(timer), {
        once: true,
      })
      // Stryker restore BooleanLiteral,ObjectLiteral

      watch()
      const result = await Promise.race([
        model.doStream({ ...params, abortSignal }),
        new Promise<never>((_, reject) => (onSilence = reject)),
      ]).catch((error: unknown) => {
        clearTimeout(timer)
        throw error
      })
      watch()
      return {
        ...result,
        stream: result.stream.pipeThrough(
          new TransformStream({
            start(controller) {
              onSilence = (error) => {
                try {
                  controller.enqueue({ type: "error", error })
                  controller.terminate()
                } catch {
                  // The stream already ended another way.
                }
              }
            },
            transform(part, controller) {
              watch()
              controller.enqueue(part)
            },
            flush() {
              clearTimeout(timer)
            },
          })
        ),
      }
    },
  }
}
