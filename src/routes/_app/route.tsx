// The signed-in app: the sidebar beside the page; anyone else goes to /sign-in. The chat list loads with the
// account in one call (getApp) on first load and when the router is invalidated (a change, or the open chat's
// agent saying it changed), not on each navigation.
import { useEffect } from "react"
import {
  createFileRoute,
  Outlet,
  redirect,
  retainSearchParams,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"

import { ChatListProvider } from "@/components/chat/chat-list"
import { ChatSidebar } from "@/components/chat/chat-sidebar"
import { WarmAgentProvider } from "@/components/chat/warm-agent"
import { DemoBar } from "@/components/ui/demo-bar"
import { SkipLink } from "@/components/ui/skip-link"
import { LIBRARY_TABS, type LibraryTab } from "@/lib/chat/library-items"
import { getApp, NAME_MAX } from "@/lib/chat/list"
import {
  type DataState,
  parseDataState,
  previewAccount,
  previewChats,
  previewEnabled,
} from "@/lib/dev/worst-case"
import { whenIdle } from "@/lib/idle"
import { isSidebarCollapsed } from "@/lib/sidebar"

export const Route = createFileRoute("/_app")({
  // find, tab and q carry an old /library link to Search's Files side (see /library).
  validateSearch: (
    search: Record<string, unknown>
  ): { data?: DataState; find?: "files"; tab?: LibraryTab; q?: string } => ({
    data: parseDataState(search.data),
    find: search.find === "files" ? "files" : undefined,
    tab: LIBRARY_TABS.slice(1).find((known) => known === search.tab),
    q:
      typeof search.q === "string" && search.q !== ""
        ? search.q.slice(0, NAME_MAX)
        : undefined,
  }),
  search: { middlewares: [retainSearchParams(["data"])] },
  // Never stale on its own, so only an invalidate loads it again.
  staleTime: Infinity,
  loader: async () => {
    const app = await getApp()
    if (app === null) throw redirect({ to: "/sign-in" })
    return app
  },
  beforeLoad: () => ({ sidebarCollapsed: isSidebarCollapsed() }),
  component: AppLayout,
})

function AppLayout() {
  const { user, chats: loaded } = Route.useLoaderData()
  const { sidebarCollapsed } = Route.useRouteContext()
  const { data } = Route.useSearch()
  const navigate = useNavigate()
  const router = useRouter()
  useEffect(
    () =>
      whenIdle(
        () => void router.loadRouteChunk(router.routesById["/_app/c/$id"])
      ),
    [router]
  )
  const chats = previewChats(loaded, data)
  const setData = (state: typeof data) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, data: state }) })
  return (
    <ChatListProvider chats={chats}>
      <WarmAgentProvider>
        <SkipLink />
        <ChatSidebar
          account={previewAccount(user, data)}
          customize={user.customize}
          collapsed={sidebarCollapsed}
        >
          <Outlet />
        </ChatSidebar>
        {previewEnabled && data !== undefined && (
          <DemoBar
            value={data}
            onChange={setData}
            onClose={() => setData(undefined)}
          />
        )}
      </WarmAgentProvider>
    </ChatListProvider>
  )
}
