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

/** How much of the window a real keyboard can cover: a portrait one tops out near 47% (an iPhone SE's, with its suggestion bar, near 56%), so 62% leaves room both ways of the 66% iOS wrongly reported; a turned phone's can take nearly all of a short window, so only one taller than the window is wrong. */
const tallestKeyboard = { portrait: 0.62, landscape: 1 }

/** The room a keyboard takes from the page. iOS can report a far shorter visual viewport after the phone turns, with no keyboard up (#545), so a measure no keyboard could make counts as none. */
export function keyboardRoom(input: {
  innerWidth: number
  innerHeight: number
  offsetTop: number
  height: number
  /** A text field has focus: with none, no keyboard is up, whatever iOS reports (it can leave a short visual viewport behind after the phone turns back). */
  typing: boolean
}) {
  if (!input.typing) return 0
  const covered = Math.max(
    0,
    Math.round(input.innerHeight - input.offsetTop - input.height)
  )
  const portrait = input.innerHeight >= input.innerWidth
  const most = portrait ? tallestKeyboard.portrait : tallestKeyboard.landscape
  return covered <= input.innerHeight * most ? covered : 0
}
