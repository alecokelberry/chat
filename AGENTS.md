# Chat

Alec's own AI chat on free NVIDIA models, on Cloudflare's free plan. The budget is $0: no paid service, no card, no domain. Keep it minimal: bring each piece in with the feature that needs it, and delete before adding.

The open GitHub issues are the plan. Before changing how something works, read its entry in `docs/decisions.md` (and add one when a decision is made or changes). `docs/nvidia.md` covers the models, `DESIGN.md` the UI, `CODING_STANDARDS.md` what review checks and which skill to run for what changed, and `README.md` running, deploying and recovering live.

## Rules

- **Free plan:** 10 ms of CPU per request (waiting on NVIDIA doesn't count) and a Worker under 3 MB gzipped. Render heavy things (markdown, code highlighting) in the browser, keep server rendering light, and never hash passwords on the server.
- **Env** comes per request through `import { env } from "cloudflare:workers"` (fine at startup too), never `process.env` at module scope.
- **Secrets** live only in Wrangler secrets, GitHub Actions secrets and a local `.dev.vars`. The repo is public: never print, log or commit one.
- **Migrations** only add; a drop ships a deploy later (`CODING_STANDARDS.md` › Migrations).
- **AI** goes only through `src/lib/ai`. Tests use the mock model, never NVIDIA; before a deploy that touches chat, `pnpm smoke` sends one real message (README › Tests).
- **UI** is built on ui-sdk (the `ui-sdk` skill) as a shadcn project on its `ui-sdk` base (the `shadcn` skill, `components.json`, the shadcn MCP server in `.mcp.json`): before writing a part, check `pnpm exec shadcn search` and `shadcn add`, and `shadcn docs <part>` for its usage. It follows `DESIGN.md`. Check it at 1440 and 390, light and dark, and list or thread changes against `?data=worst` at 390 (dev only). ui-sdk ships no MCP server or CLI; its agent tooling is the bridge (`window.agent`), WebMCP, the skill and the docs in `node_modules`. When ui-sdk itself has a bug, work around it, offer to report it with the skill's report-a-bug steps, and file on `vercel-labs/ui` only after Alec says yes.
- **Docs first:** before writing against a fast-moving package, read its version-matched docs in `node_modules` (`@ui-sdk/react/docs/llms.txt`, `@tanstack/*/skills`, `agents/docs`, `ai/docs`).
- A new part gets a comment at its top saying what it is and how it works, in a few lines; `no-comments` keeps this note and trims the rest.

## How work flows

1. **Plan:** `grilling` (with `domain-modeling`), `prototype` what can't be settled on paper, then `to-spec` and `to-tickets`. An agreed issue is the go-ahead; ask Alec again only about UI direction he hasn't seen and anything that takes live down. Each ticket lists the files it expects to change; a piece two tickets would both add lands first as its own ticket, and two tickets on one file get a "blocked by" link. At most three build threads run at once.
   - **Small visual tweaks skip planning:** only styles, tokens, classes or non-interactive copy (not a control's label or accessible name), in at most 3 files and about 60 lines (tests and screenshots don't count). Alec's ask is the go-ahead, and the PR body says what changed and why in place of `Closes #N`. Anything touching the server, data, behavior, accessibility roles or names, or adding a component, or outgrowing the limit, goes through planning.
2. **Build:** read the ui-sdk docs for each part used and how `alecokelberry/chat-archive` (a reference, not a spec) did the same thing. `implement` one ticket per branch, test-first with `tdd`, running the skills `CODING_STANDARDS.md` › Skills, by what changed lists for what changed. Rebase onto `origin/main` and run `pnpm verify` before the PR. Each ui-sdk beta gets its own PR: diff the new release's `docs/` and `skills/ui-sdk` against the installed copy, read the changed pages for parts we use, run `expectNoHeldStart`; it fails if a release brings back the sheet start-time bug (ui-sdk#1085, fixed in beta.26; docs/decisions.md, Nov 27). When a rebase conflicts, read why each side changed (its commit, PR or issue) and keep both intents where they fit; rerun the checks before `git rebase --continue`, and abort only when the right resolution is unclear.
3. **Ship:** one PR per ticket or tweak, titled as a plain imperative sentence, body from the `pr` skill in the template's sections, with screenshots for UI changes (390 wide light, 1440 wide dark). The `review` workflow reviews it once when it opens; fix its real findings in one round, and leave `code-review` and `security-review` to it. Alec's standing go covers a green PR whose review is addressed (live data, secrets and iPhone feel checks still need him): bring the branch up to date and turn on auto-merge (squash). Each push to `main` deploys.
4. **Learn:** `retro` after a build that went badly, `diagnosing-bugs` for a hard bug, `cloudflare:workers-profiling` when live CPU passes 10 ms, `cloudflare:web-perf` for a slow load or a laggy phone. No project verification skill exists yet: `create-verification-skill` makes it once (it drives the app through `window.agent` snapshot, act and query, and clicks only what the bridge can't reach), and `maintain-verification-skill` keeps it honest.

### Verify at the right level

Cheapest level first: types, lint and static security checks; unit and property tests for logic; integration tests at real seams (D1 through the test double in `src/lib/chat`); e2e, screenshot and accessibility tests for user flows; mutation tests to check the tests catch bugs; load or fuzz tests where input or traffic is risky; model-based properties for critical state machines and permissions; monitoring for what only shows up live. Use only the levels the change needs, put each test at the cheapest level that catches its bug (pure logic never in Playwright), and say in the PR which levels ran and which were skipped and why.

- While iterating, run only what changed: `pnpm test <file>` or `pnpm e2e <file>`, or `--changed` (Vitest) and `--only-changed` / `--last-failed` (Playwright). The full suite runs once, in `pnpm verify`.
- Unit tests are Vitest in Node, for pure logic, beside the module (`*.test.ts`). A rule that must hold for every input is a fast-check property (`it.prop`), with inputs spread wide enough to reach the edge (fast-check's doubles cluster near 0). `pnpm mutate --since origin/main` shows which planted bugs in your `src/lib` changes the unit tests miss.
- Screenshots: `e2e/screenshots.spec.ts` compares key screens with Linux baselines from CI. After a change meant to move pixels, run the `screenshots` workflow on the PR's branch (it commits the new PNGs) and read the changed PNGs.
- A flaky test has a cause, in the app or the test: find it and fix it there; skipping, retrying or sleeping only hides it. Wait on what the page shows, or on `settled()` (`e2e/session.ts`) to check that something didn't happen. When no cause turns up, delete the test and say why in the PR.
- Commits: one logical change each, a plain-English imperative subject (ideally 50 characters, at most 72) and a body that says why (not Conventional Commits). `main` gets one commit per PR, from its title and body.

## Skills

- Issues live on `alecokelberry/chat` with no labels besides the `wayfinder:*` ones (skip the `ready-for-agent` label `to-spec` and `to-tickets` add). A spec is the parent issue, its tickets are sub-issues with native "blocked by" links.
- Single domain context: `GLOSSARY.md` at the root, and `docs/decisions.md` where skills say `docs/adr/`.
- `.claude/skills` are stock copies from upstream (`skills-lock.json`, `pnpm skills:update`): put conventions here, never in their files. Where a pstack skill points to `/why` or `poteto-mode` (not installed), trace the symbol by hand. Git hooks are `.githooks` with oxfmt, already set up.
