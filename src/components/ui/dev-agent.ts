// The ui-sdk agent bridge, in dev and e2e builds only: window.agent.snapshot() and act() drive the controls.
// Imported by __root before the app renders, since the bridge only sees components mounted after it.
import { createAgent } from "@ui-sdk/react/agent"

import { devBuild } from "@/lib/dev/dev-build"

if (devBuild && typeof window !== "undefined") {
  Object.assign(window, { agent: createAgent() })
}
