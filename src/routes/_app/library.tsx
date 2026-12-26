// The Library is Files, a dialog opened from the sidebar's Files row; an old link opens it with its tab and query.
import { createFileRoute, redirect } from "@tanstack/react-router"

export const Route = createFileRoute("/_app/library")({
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/",
      search: {
        data: search.data,
        find: "files",
        tab: search.tab,
        q: search.q,
      },
      replace: true,
    })
  },
})
