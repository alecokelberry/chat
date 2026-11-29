// Keyboard fit: decides when the app shell follows the iPhone's visual viewport (iOS pans the page instead of resizing it) and where.
// It stays on after the keyboard drops until the pan is undone, so a tapped header button doesn't move before its click (#397), and takes the page's scroll when offsetTop lags the pan (#398).

export type FitInput = {
  keyboard: number
  offsetTop: number
  scrollY: number
  scale: number
  height: number
}

export function keyboardFit(wasOn: boolean, input: FitInput) {
  const top = Math.max(input.offsetTop, input.scrollY)
  const panned = input.scale === 1 && top > 0
  const on = input.keyboard > 0 || (wasOn && panned)
  return { on, top, height: input.height }
}
