// The Library moved into Search as its Files side; an old link opens Search there with its tab and query.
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
