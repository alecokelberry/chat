// cn joins class names and merges Tailwind conflicts, with the app's own tokens registered. A new token goes here too.
import { createCn } from "cn/config"

export const cn = createCn({
  extend: {
    theme: {
      spacing: [
        "icon",
        "sidebar",
        "sidebar-rail",
        "sidebar-header",
        "list-overlap",
        "draft",
        "draft-inline",
        "header",
        "header-content",
        "dialog-top",
        "dialog-list",
        "dialog-height",
        "image-viewer",
      ],
      radius: ["item", "overlay", "composer"],
      container: ["composer", "signin", "dialog", "dialog-wide"],
      ease: ["standard", "decelerate", "spring", "out-quint"],
    },
    classGroups: {
      "font-family": [{ font: ["display"] }],
      duration: [
        {
          duration: ["fast", "base", "menu", "pane", "spin", "sidebar"],
        },
      ],
    },
  },
})

export const pageTitle = (name: string) => `${name} – Chat`

/** For a button's onMouseDown: the press leaves focus where it was (in the field beside it), as a tap on a button would
 *  otherwise take it. Keyboard focus still reaches the button. */
export const keepFocus = (event: { preventDefault: () => void }) =>
  event.preventDefault()
