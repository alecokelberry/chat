import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { holdGuard } from "./hold-guard"

const touch = Object.assign(new Event("pointerdown"), { pointerType: "touch" })
const mouse = Object.assign(new Event("pointerdown"), { pointerType: "mouse" })

function setup() {
  const page = new EventTarget()
  const guard = holdGuard(() => page)
  const open = (event: Event) =>
    guard.onOpenChange(true, { reason: "trigger-press", event, cancel() {} })
  const outsidePress = () => {
    const cancel = vi.fn<() => void>()
    guard.onOpenChange(false, { reason: "outside-press", cancel })
    return cancel.mock.calls.length > 0
  }
  const click = () => {
    const preventDefault = vi.fn<() => void>()
    guard.onClickCapture({ preventDefault })
    return preventDefault.mock.calls.length === 0
  }
  const send = (type: string) => page.dispatchEvent(new Event(type))
  return { open, outsidePress, click, send }
}

describe("holdGuard", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("refuses the lift's click and outside press until just after the finger lifts", () => {
    const { open, outsidePress, click, send } = setup()
    open(touch)
    expect(click()).toBe(false)
    expect(outsidePress()).toBe(true)
    send("pointerup")
    expect(click()).toBe(false)
    vi.advanceTimersByTime(400)
    expect(click()).toBe(true)
    expect(outsidePress()).toBe(false)
  })

  it("guards nothing when a mouse opens the menu", () => {
    const { open, outsidePress, click } = setup()
    open(mouse)
    expect(click()).toBe(true)
    expect(outsidePress()).toBe(false)
  })

  // #539: in the installed app WebKit can drop the lift's pointerup and pointercancel.
  // The next finger down proves the hold is over, so its tap must work at once.
  it("ends the hold when the next finger comes down, even if the lift was never sent", () => {
    const { open, outsidePress, click, send } = setup()
    open(touch)
    send("pointerdown")
    expect(click()).toBe(true)
    expect(outsidePress()).toBe(false)
  })
})
