# DESIGN.md

Quiet and neutral. The sidebar, the chat and its menus are near-monochrome, and the reply is what you look at. Light and dark, one responsive layout from 390px up.

Values live in `src/styles/app.css`, and how each component works lives in a comment at the top of its file. This file holds the rules and the taste, and lint enforces what it can.

Carried over from the first Chat (alecokelberry/chat, archived). Components arrive as each feature needs them; until then a section may describe a part that isn't here yet.

## Principles

- One primary answer per screen, top left, biggest. Everything else supports it.
- Hierarchy by size and position first. Color always means something.
- Dense is fine when it's aligned. Tables beat cards for many like things.
- Reorder for phones, don't just stack.
- No alerts: no verdicts, status dots, warning badges or "slow" flags.
- A redesign changes how something is shown, not whether. Dropping something is said out loud.

## Tokens

Every value is a named token in `src/styles/app.css` (`:root`, its `dark` variant, `@theme inline`). Use the utility, never `[…]`. A new token name also goes in `createCn` in `src/lib/utils.ts` (when it lands with the first component) so `cn` merges it. Quarter steps on the 4px scale (`gap-2.75`) are on-scale.

## Colors

Semantic tokens only; no `dark:` color overrides. The palette is neutral grays: `#f9f8f7` with ink `#2c2c2b` in light, and `#1e1d1d` with `#e6e5e3` in dark, the `popover` a step darker than the page in dark so menus read as their own layer (the phone drawer is the page's color: the pushed chat's rounded edge separates the two). Everything is near-monochrome except:

- **Accent** (`send`, pink unless Settings › Appearance picks another): the send button, New Chat's plus (Grok's is blue), the sign-in pill's go circle and selection, and a streaming reply's caret, nothing else. Each choice is a light and a dark color that keep 3:1 against the send button's ink (`src/lib/accent.ts`). Focus is the stock gray `ring`, for keyboard focus only.
- **Status** (`destructive`): the shell's own feedback, never data. A success or warning color comes back with the first feature that needs one.

## Type

Geist and Geist Mono, both variable; large titles (Settings' title, error headings, and the new chat greeting on a computer) are Geist too, no serif. The one serif is Source Serif 4 (variable, self-hosted, weight axis only), used only for the new chat greeting on a phone. Six sizes: `text-xs` 12/16, `label` 13/20 (sidebar section labels and the Chats header), `sm` 14/20 (sidebar rows, New Chat), `base` 15/24, `2xl` 20/26 and `3xl` 28/36. The sidebar's sizes are Grok's, measured on grok.com. Two weights: `font-normal` (425) and `font-medium` (525). Small sizes track slightly open (+0.01em at 12px), and display sizes sit at 0. App code never sets `leading-*` or `tracking-*`. Chat prose is `typeset typeset-docs` (`src/styles/`), the one place bold is used, at 650. Text fields on touch screens stay at 16px. Sizes are in rem, so they follow the browser's text size.

## Motion

Motion is quick and functional.

| What                                                                                                        | Duration                 | Curve             |
| ----------------------------------------------------------------------------------------------------------- | ------------------------ | ----------------- |
| Hover and color; letting go of a press                                                                      | `duration-fast` 120ms    | `ease-standard`   |
| Pressing in (`press`: colors snap, 97% scale over 80ms, from the moment a finger lands via `data-pressing`) | 0 / 80ms                 | `ease-decelerate` |
| Menus and tooltips (`popup-motion`: fade and 95% zoom from the trigger)                                     | `duration-menu` 120ms    | `ease-decelerate` |
| Dialogs' scrims                                                                                             | `duration-pane` 200ms    | `ease-standard`   |
| Sidebar collapse                                                                                            | `duration-sidebar` 200ms | `ease-spring`     |
| A reply step opening (`transition-collapse`: its height, measured by ui-sdk's Collapsible)                  | `duration-pane` 200ms    | `ease-standard`   |
| Phone sidebar (ui-sdk's Drawer: it follows the finger and settles on its own iOS spring)                    | spring                   | spring            |
| Toasts (`toast-stack`: slide in from their edge, leave the way they're swiped)                              | `duration-toast` 500ms   | `ease-out-quint`  |
| An icon swap, like Copy turning into a check (`transition-swap`: fade and scale)                            | `duration-base` 180ms    | `ease-standard`   |
| The theme's sun and moon trading places (`transition-spin`)                                                 | `duration-spin` 300ms    | `ease-standard`   |
| A chevron turning as its part opens                                                                         | `duration-fast` 120ms    | `ease-standard`   |
| A streaming reply's new words (`word-in`, a one-way entrance; Reduce Motion: none)                          | `duration-base` 180ms    | `ease-standard`   |
| Jump to latest (fade, 95% zoom and a rise, like a menu)                                                     | `duration-menu` 120ms    | `ease-decelerate` |

- Use transitions, not keyframes, so motion can be interrupted: `popup-motion` (menus, tooltips, popovers, the combobox and date picker), dialog scrims, the toast stack and sheets all stay transitions (or ui-sdk's own translate), because tw-animate-css's `animate-out` starts from the resting style, so closing a popup mid-open flashes back to full opacity (measured). `tw-animate-css` (imported in `app.css`) is for shadcn registry parts that nothing interrupts, such as an accordion or a one-way entrance; when `shadcn add` brings a popup file with `animate-in`/`animate-out`, swap them for `popup-motion`. Under reduced motion they take the `motion-safe:` prefix (`motion-safe:animate-in`), so nothing moves and the part simply appears; a lint rule on `animate-in` would also flag those allowed uses, so review checks it. The exception is a loop that shows work under way (the spinner, the "Thinking" shimmer, a streaming reply's caret breathing once a second), which nothing interrupts. Under reduced motion these loops hold still.
- Animate only `transform`/`scale` and `opacity` on things that move. The exceptions are a Collapsible's height, the way ui-sdk animates it, and the computer's sidebar width, which moves the chat beside it.
- Keyboard-triggered actions (⌘K, send, switching chats, switching the theme) never animate: a theme change snaps every color at once (`ui/preferences.tsx`).
- Touch feedback starts on pointerdown (`ui/press-feedback.tsx`, mounted once by the root; `active:` matches `data-pressing`) and lasts at least 90ms, so a quick tap on iOS always shows. A scroll taking over or a finger sliding 12px off the control lets it go.
- Under reduced motion, movement and scale stop and fades stay (`press` scales only under `no-preference`; a toast fades where it sits).
- Durations and curves are the tokens in the table; `ui/motion-tokens` lints the rest.
- Route changes don't animate: switching chats is one of the most frequent things you do here. View transitions stay out.

## Access

WCAG 2.2 AA is the floor. Lint can't check it; axe catches some, so check the rest by hand.

- **Settings:** no search. On a computer one page: a profile header, then small muted group headings (Appearance, Chats, Usage) over Cards of rows, and Sign out once as a full-width button at the bottom. On a phone a list that opens a page for each group, as Claude's app does: a centered "Settings" title with a round glass Close at the start, the profile card, one Card of rows (icon, name, the group's current value for Appearance, a chevron), and Sign out as a red row with its icon; a group's page slides in from the side (`translate` alone, instant under Reduce Motion) with its name centered, and a round glass Back at the start that does not slide: it is one button over the pages, since a finger loses a tap on a button that moves, holding what that group holds on a computer. Back, Escape and the browser's Back step out of a page before the sheet closes. Cards and Sign out are filled with the quiet surface (`muted`), never outlined. A choice between two words is a Segmented Control (Theme, Sort by), never a lone icon. A row has one description, and none that repeats its name.
- **Audits:** `e2e/a11y.spec.ts` scans sign-in, a new chat, a markdown reply and Settings with axe, at 390 in light and 1440 in dark (contrast follows the scheme, structure the width), and fails on serious or critical WCAG 2.2 AA problems. A new screen adds itself to it when it lands.

- **Focus:** a solid 2px `ring` (3.5:1 light, 3.7:1 dark) on keyboard focus only, and the same 2px for an invalid field. Never a soft glow under 3:1. `outline-hidden` keeps an outline in forced colors.
- **Skip to content:** the first Tab on a signed-in page shows a pill at the top left that moves focus to the page's `<main id="main">` (`ui/skip-link.tsx`). A new signed-in page's `main` takes `id="main" tabIndex={-1}`.
- **Targets:** at least 24px. Small buttons keep their look and get a bigger invisible touch area from `::after` (40px on touch screens); two such buttons side by side keep 16px between them there, so the areas don't overlap.
- **Text:** every word is 4.5:1, labels and placeholders included: the quietest ink is `muted-foreground` (and `sidebar-muted` for section labels), 5.0:1 light and 5.8:1 dark. Red text on a red tint is `destructive-foreground`.
- **Wrapping:** headings balance and paragraphs wrap pretty (`text-wrap`, set once in app.css).
- **Transparency:** under `prefers-reduced-transparency` nothing blurs. Panels are opaque, so menus never use `backdrop-blur`. The two things that float over scrolling content are the exception, and both go opaque under it (the `reduced-transparency:` variant): glass buttons and the header's blur edge. iOS Safari doesn't support `prefers-reduced-transparency`, so on an iPhone they always blur; there is no setting for it.
- **Glass:** what floats over content (the header's buttons, Jump to latest, a viewer's arrows) is a round Button `variant="glass"` (`size="glass"` is 40px with a 48px touch area): `popover` at 60% under a 16px blur, the `tooltip` hairline shadow and a `border-strong` ring, which keeps it visible in dark. Header buttons: the sidebar on a phone (two lines, the top one longer; Search is only in the drawer), Chat actions, and on a phone's new chat Private (a round glass toggle named "Private", filled with the accent color while on, at the header's end; a computer keeps Private in the composer's tool row). Under the header, the thread fades under a blur edge (`MessageScroller`) that is there only while something is scrolled under it, and a forced-colors screen draws a rule instead. Jump to latest sits at the end of the composer's column, 12px above the composer; on a phone it overlaps the right of the last lines, which the blur keeps readable.
- **State in the URL:** a view you'd want to come back to lives in the query string, so reload, Back and links keep it. The exception is a dialog's inside, Files' tab and name: a dialog is not an address, so they live in Files and start fresh each time it opens (an old `/library?tab=&q=` link still opens it on them).
- **Copy:** loading states and placeholders end in "…" (`Loading…`, `Ask anything…`).

## Components

`src/components/ui` holds every part, in shadcn's file shapes on ui-sdk (`docs/decisions.md` says why each is as it is). Feature parts live in `components/chat`, `library` (Files) and `settings`.

Every control appears once: Search, New Chat, Private, Settings and Sign out each have one place on a screen (the Dec 24 design review), so a new control replaces or joins an existing one, never repeats it.

- **From shadcn's registry, restyled:** Attachment, Avatar, Bubble, Card, Code Block (shell only), Dropdown Menu (names only), Empty, Input Group, Item, Message, Popover, Sidebar (names and attributes only), Tabs, Toast, Toggle, Toggle Group, Trace.
- **Ours, same names as shadcn's:** Button, Command, Dialog, Field, Kbd, Spinner, Tooltip, and the Message Scroller. The registry's versions would drop the phone sheet, keyboard lift, windowed rows, shortcut hints or a smooth long-chat scroll.
- **Not in shadcn:** Carousel, Date Picker, File Input, Image Viewer, Meter, Segmented Control, Usage, Settings layout and the rest of the app's own parts.

## Which ui-sdk part

Every control is a ui-sdk part, so keyboards, screen readers and agents all see it. Pick from the ui-sdk skill's table; anything pressable is a Button, never a raw `<button>`, and a destructive action offers Undo in a toast instead of a confirm (Delete), or confirms in an AlertDialog where nothing can be put back.

- **Names:** every control has one, from its label part or `aria-label` on an icon-only one. Labels differ where they sit, so a row's menu is "Actions for <chat title>", not "Actions".
- **State:** style from `data-slot` and state attributes, and animate popups with `data-starting-style` and `data-ending-style` from `--transform-origin`. An async action returns its Promise, so the part shows `data-pending` itself.
- **Selecting chats (phone drawer):** a row's menu has Select (not on a computer). Selection mode swaps the drawer's top for "N selected" (a status, announced as it changes) with a round glass ⋯ (Select all ticks the rows on screen, Deselect all) and a round glass ✓ that leaves; the header is portaled over the drawer's top spacer, so the list never moves, each row becomes a label in the chat row's own look (same size and left edge, so the list doesn't jump) with a round Checkbox at its end and a ticked row takes the selected fill; Chats stays open, so a ticked row is never out of sight; the bottom bar becomes one round glass Delete (disabled at 0). Delete removes them at once with one "Deleted N chats" toast and Undo. Closing the drawer leaves selection.
- **Phones:** Menu, Select, Popover and Dialog take `presentation="auto"`, a sheet on a phone. A Dialog's sheet holding a text field is nearly the visible height (`sheet-tall`) and is lifted above the keyboard by ui-sdk. Search is the exception: its phone sheet is a whole screen (`screen`: the visible height, square, page-colored, no handle and no dim, since no page shows behind it), with a glass search field, a clear button inside it (only with text) and a glass X; the status bar keeps the page color under it. A sheet moves only by ui-sdk's own translate: no fade, zoom, shadow or blur of ours animates while it slides (the archived Chat's sheets felt laggy on an iPhone). Menu, Select, Popover and Dialog sheets float (`sheet-float`): 8px inside the screen's sides and bottom edge, all corners round (the home indicator's room is padding inside the sheet, as in Claude's model sheet), no shadow, so the page shows in the gap, as in Claude's model sheet; ui-sdk places a sheet by its top, so a negative top margin lifts it, and a drag down still follows the finger. They are never lifted for a keyboard (they hold no text field). The chat's image viewer (`edge`) stays edge to edge, so a photo's corners aren't cut, with `sheet-bleed` carrying its fill past the bottom so iOS's bounce shows more sheet, never the page; the library's viewers (`full`) are plain full-screen dialogs (`presentation="dialog"`), marked `data-screen` like Search so the status bar and Safari's toolbar keep the page color under them: the scrim code treats any `[data-screen]` surface, whatever its presentation, as covering the page. When the + chooser closes the text box is blurred on a touch screen, because iOS gives it focus back without a keyboard, which would keep the tab bar hidden. The phone sidebar is a Drawer from `start`, 83% of the screen wide (at most 22rem), that pushes the chat aside by its own width (a `DrawerOutlet` around the page, following the finger) instead of dimming it: its backdrop is clear and only catches taps, so the status bar keeps the page color. The drawer is the page's color with no shadow; the pushed chat is a rounded card (48px start corners in the outlet's own keyframes, a hairline that follows `--drawer-progress`). Rows are 17px on 44px. The chat list reads like Claude's Recents: Pinned on top, then one Chats heading (folds, with its sort button at the end) and the chats under it with no day labels (Today, Yesterday…); the computer sidebar keeps its day groups. The bottom is a bar over a fade of the list, above the home indicator: a round glass avatar button (opens Settings), a glass Search field (a button that opens the Search screen, so no keyboard opens in the drawer) and a round glass New Chat button with the accent plus, 48px each with 10px gaps. New Chat opens a small popover (never a sheet, `presentation="popover"`) above it with two 44px rows, New chat and Private chat, each closing the drawer; the ⌘J shortcut skips the menu and opens a new chat; the list scrolls clear of it. Search is not at the drawer's top, and neither is Files: on a phone it is the tab bar's second tab.
- **Lists of options:** a listbox (Search's Command) holds only options. A result's … (CommandRow) is for the pointer: hidden from assistive tech and out of the tab order, since the sidebar's row and the chat's header hold the same actions; its menu renders outside the list, and a rename takes the search field's place (CommandFieldEdit).
- **Agents:** a destructive or sending action carries `data-agent-confirm="<what it does>"`; private text carries `data-agent-hidden`. In dev, `window.agent.snapshot()` lists every control and `window.agent.act()` drives it: use it to check a screen.
- **Icons:** all lucide, default 2px stroke, sized by where they sit (14 row actions, 16 menus, 18 palette rows, 20 nav rows and icon buttons). One icon per meaning: a chat is the round speech bubble (`ChatIcon`) and a private chat the dashed circle (`PrivateChatIcon`), both from `components/ui/chat-icons.ts`, and New Chat is the pink plus glyph (`NewChatGlyph`) wherever it is a row. Lint stops lucide's own message and dashed-circle icons elsewhere.
- **Composer:** two rows: the text on top, then + and the model pill on the left and Send on the right. On a phone an empty, unfocused composer rests as one row (+, "Ask anything…", Send, 50px) and grows upward to the two rows, with the pill, once it has focus, text or a file, or while its model list is open (`resting` in `app.css`; nothing animates it); it docks at the bottom either way. A new chat docks it at the bottom, as a saved chat does. On a phone there are no starters: the greeting ("Good morning, Alec" by the owner's clock, "Private chat" and its note on a private page) is in the serif, centered both ways in the space above the composer under a 32px accent chat-bubble mark (dashed circle on a private chat), as in Claude's app. On a computer the starters sit above the composer and the greeting is Geist.
- **Left edge:** one line. A chat row's text starts 12px inside the row, and everything else in the sidebar and the phone drawer starts there too: the header icons, New Chat and Files icons, section labels (Pinned, Chats, the day groups), the account's avatar (on a phone the avatar and New Chat are round buttons in the bottom bar, off the line). On a computer (640px and wider) the composer's text, in a saved chat and a new one, starts where a reply's does (the pill's outline sits 24px outside both); on a phone the reply fills the column and the pill's outline sits on its edge, so the text sits inside the pill. The collapsed rail keeps its icons centered. `e2e/left-edge.spec.ts` measures it.
- **Starters:** on a computer only, three quiet rows above a new chat's composer, each a 20px icon then the words, left-aligned, at least 40px tall (a long one wraps) with 12px corners, not chips (a Button `starter`). A tap puts the words in the composer and focuses it, sending nothing. They go once there's a draft or a file, so the composer has the room, and return when it's cleared.
- **Attachments:** the + at the composer's start is a plain button that opens the system picker at once, on a phone too: the iOS Simulator showed iOS's own chooser for Photos and Files alike, so a menu of Camera, Photos and Files (tried in #680) only added a tap; paste and a drop anywhere on the page add files too, a dimmed overlay saying "Drop to attach" while files are dragged. Attached files are FileInput items above the text: 56px tiles with 12px corners (an image's thumbnail, a document's 176px Attachment), each with a 20px ✕ on its top corner, in a row that scrolls sideways and fades at its ends, never widening the composer. A sent question shows its images as 64px (80px on a computer) thumbnail Buttons above the bubble, each opening an ImageViewer (a Dialog sized to the image, a sheet on a phone), and its documents as Attachments. A long file name gives way in the middle, keeping its end.
- **Global parts** arrive with their first use: `Preferences` with `createColorScheme` for the theme (replacing the fixed `data-color-scheme`), `OverlayHost` for toasts (`ui/toast.tsx`, shadcn's Toaster shape on OverlayHost: always dark, 356px at the bottom right, between the gutters at the bottom on a phone (a dark toast at the top turns Safari's status bar black), no close button) and later `confirm()`, `ScrollArea` under the thread's `MessageScroller` (`role="log"`), which opens at your last message rather than sticking to the end.

## Screens

| Screen   | Answers                                                                    |
| -------- | -------------------------------------------------------------------------- |
| New chat | What can I ask?                                                            |
| Chat     | The reply, and what the model did to get it                                |
| Files    | Where's that file I sent? (a computer's row under New Chat; a phone's tab) |
| Sign-in  | One tap: your passkey                                                      |

## Taste

What Alec picked and why. New work starts here.

- Likes: simple and beautiful over informative-looking. Room around things. Color wherever it means something.
- Dislikes: the generic dashboard look; alerts and verdicts of any kind; glow, gradient fills, pulsing dots and other AI slop.
- One look across the app: options differ in form, never in type, color and feel. The look can change as a whole when he agrees.
- The look (Nov 20): Grok's. Neutral ink (`#2c2c2b` on `#f9f8f7`, `#e6e5e3` on `#1e1d1d`) and alpha tints; the sidebar is the same plane as the page; menus and the composer are a raised `popover`/`surface`. The archived Chat's DESIGN.md has the per-component measurements; bring each in with its component.
- Works best: one change shown at a time, then his reaction. A direction he likes gets refined, not replaced.

## Phones

- **Tab bar:** under the composer, two round icon tabs (`TabBar`, over ui-sdk's Tabs with no panels): Chat (the speech bubble) and Files, 76px by 44px with 56px between, above the home indicator. A pill slides to the current tab by translate alone (`TabsIndicator`; Reduce Motion turns the slide off), and a tap also pops the tab's name up in a small ink pill for about a second, since the icons carry no text (their names are for screen readers). There is one bar for the whole shell and it never moves: Files is a screen in the shell above the page (`FilesScreen`, absolutely placed over the page and under the bar, not a sheet), so switching tabs slides nothing over the bar. The page under it is `inert` but stays mounted, so its scroll, draft and private chat are as left; Back and the edge swipe close it (`useBackCloses`). The bar hides while a text field has focus on a touch screen (the `typing` variant: focus moves with the keyboard, whereas ui-sdk's `data-keyboard` clears about 0.3 s after it closes and made the bar pop in after the composer had settled). Files' phone header is a large "Files" title (28px) under two round glass buttons at the header's end, Search (opens the name field below the title) and Filter (a menu of All, Images and Documents); a computer keeps its dialog, field and tabs, and has no bar.
- iOS blurs the top edge unless a full-width, solid, sticky box covers it: a page's `main` is `sticky top-0 bg-background`, or, in the signed-in app, the shell around it (`chat-sidebar.tsx`). iOS 26 and later color the status bar from that box, not `theme-color`, in Safari and the Home Screen app alike, and sample it again only when a fixed or sticky element comes or goes, never while anything in the top layer shows. So a theme change shows a plain strip for one frame with the drawer and menu hidden, and iOS fades the bar to the new color, with no reload (`ui/preferences.tsx`); `e2e/status-bar.ts` models the rules. At launch the Home Screen app reads `theme-color`, so the server writes the saved theme's color (a `theme` cookie, `lib/theme.ts`).
- Installed, the app paints under the notch and home indicator (`viewport-fit=cover`): a full-screen page pads with `safe-area` instead of `p-4`, and `theme-color` gives other browsers' bars the page's `background`.
- Text fields are at least 16px on touch screens, so iOS never zooms on focus.
- Heights against the viewport are `svh` or `dvh`, never `vh`, which jumps when the iPhone keyboard opens.
- Hover never changes anything on touch. Every `:hover` sits under `@media (hover: hover)` (Tailwind's `hover:` already does; hand-written CSS must too). iOS treats a tap that changes the look on hover as a hover and drops the click, so it takes two taps.
- Playwright can't emulate safe areas or the keyboard. Measure, then have Alec check on the phone.

## Never

- Arbitrary values, raw colors or `style={}` outside `src/components/ui`. Add a token or a variant.
- `className` overrides of a component's color, type, spacing or shape in app code.
- A hand-rolled control, `role=` or animation when ui-sdk ships one.
- A second theme.

`pnpm lint` enforces this (@shadcn/lint and `lint/ui-plugin.js`).
