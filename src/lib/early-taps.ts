// Which early taps to replay now, which to wait on, and which to drop (early-taps.tsx).
export const MAX_AGE_MS = 10_000

export type Tap<El> = { el: El; at: number }
export type Probe = { connected: boolean; hydrated: boolean; disabled: boolean }

/** Clicks the hydrated, enabled ones, keeps the not-yet-hydrated ones, and drops the gone or expired ones. */
export function settleTaps<El>(
  taps: Tap<El>[],
  now: number,
  probe: (el: El) => Probe
) {
  const click: El[] = []
  const keep: Tap<El>[] = []
  for (const tap of taps) {
    const state = probe(tap.el)
    if (!state.connected || now - tap.at >= MAX_AGE_MS) continue
    if (!state.hydrated) keep.push(tap)
    else if (!state.disabled) click.push(tap.el)
  }
  return { click, keep }
}
