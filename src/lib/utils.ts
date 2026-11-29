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
      duration: [
        {
          duration: ["fast", "base", "menu", "pane", "spin", "sidebar"],
        },
      ],
    },
  },
})

export const pageTitle = (name: string) => `${name} – Chat`
