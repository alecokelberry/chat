// The icons that stand for a chat, one per meaning, so the same idea never
// looks two ways. A chat is the round speech bubble (the app's mark, the
// favicon and Home Screen icon in public/icon.svg), so the sidebar mark, the
// Search rows and the Library's "Open chat" all show it; a private chat is
// the dashed circle. Import these, never lucide's own message icons
// (oxlint.config.ts stops it).
export { MessageCircleIcon as ChatIcon } from "lucide-react"
export { CircleDashedIcon as PrivateChatIcon } from "lucide-react"
