// Runs work once the browser is idle: requestIdleCallback where there is one, else a short timeout.
// Work waits at most 2 s. Returns its cancel.
export function whenIdle(work: () => void) {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(work, { timeout: 2000 })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(work, 300)
  return () => clearTimeout(id)
}
