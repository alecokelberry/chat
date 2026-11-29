// Any address under the signed-in app no other route claims: the route's own page, because a thrown
// notFound() would make TanStack Router replace the whole layout.
import { createFileRoute } from "@tanstack/react-router"

import { NotFoundPage } from "@/components/error-page"
import { pageTitle } from "@/lib/utils"

export const Route = createFileRoute("/_app/$")({
  head: () => ({ meta: [{ title: pageTitle("Not found") }] }),
  component: NotFoundPage,
})
