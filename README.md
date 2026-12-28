# Chat

My own AI chat on free NVIDIA models, running on Cloudflare's free plan. A personal project: see `AGENTS.md` for how it's built and the open issues for where it's going.

## Running it locally

Make a `.dev.vars` like this, then `pnpm wrangler d1 migrations apply chat --local` and `pnpm dev`:

```
BETTER_AUTH_SECRET=<any 32+ characters>
SETUP_CODE=<anything; /setup#<it> adds a passkey>
OWNER_USER_ID=<anything; /setup makes this account if it is missing>
DEV_SIGN_IN=1
PASSKEY_RP_ID=localhost
MOCK_MODEL=1
NVIDIA_API_KEY=<from build.nvidia.com, or anything with MOCK_MODEL=1>
AI_GATEWAY_URL=https://gateway.ai.cloudflare.com/v1/<account id>/chat/custom-nvidia/v1
AI_GATEWAY_TOKEN=<the gateway's token, or anything with MOCK_MODEL=1>
KEENABLE_API_KEY=<from keenable.ai (keen_…), or anything with MOCK_MODEL=1>
```

`DEV_SIGN_IN=1` shows "Sign in as Dev" on `/sign-in`, on localhost only. `MOCK_MODEL=1` answers with the mock model instead of NVIDIA; leave it out to talk to Super through the AI Gateway.

## Tests

`pnpm e2e` builds and runs the browser tests on the mock model; they never call NVIDIA. After a merge that touches chat (each push to `main` deploys on its own, so it can't run first), `pnpm smoke` sends one real message to Super through the AI Gateway, with the three NVIDIA and gateway values exported in the shell (not just in `.dev.vars`). The request then shows in the gateway's logs.

## Deploying

Every push to `main` deploys through Cloudflare Workers Builds, which runs `pnpm run deploy`: it builds, applies new migrations to the live database and deploys to chat.alecokelberry.workers.dev. Run it by hand only if Workers Builds is down.

Every push to another branch builds a Preview with `pnpm run deploy:preview` (except a push that changes only files under `e2e/`, which the Worker's Preview build settings exclude), and Workers Builds comments its address on the PR: `<branch>-chat.alecokelberry.workers.dev`. Previews share the `chat-preview` database, which gets the branch's migrations, and have their own secrets, never the live ones. Each side has its own passkey, so your phone offers one at a time: live's belongs to `chat.alecokelberry.workers.dev`, and one passkey belonging to `alecokelberry.workers.dev` signs in on every Preview. Sign-in offers only the passkeys the server knows, so a stale one on the phone doesn't appear.

### Secrets

A deploy fails while one of the Worker's secrets is missing. Put a live one with `pnpm wrangler secret put NAME` and a Preview one with `pnpm wrangler preview base-config secret put NAME`; each is read from the keyboard, never typed into the command. Keep `.dev.vars` on the Mac in step. Rotate one when it may have been seen.

| Secret                    | Made at                                                    | Goes in                                    | Rotating it                                         |
| ------------------------- | ---------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------- |
| `BETTER_AUTH_SECRET`      | Any 32+ random characters (`openssl rand -hex 32`)         | Worker: live and Previews (each its own)   | Signs everyone out                                  |
| `SETUP_CODE`              | `openssl rand -hex 24`                                     | Worker: live and Previews                  | Nothing: it's replaced after every use (below)      |
| `NVIDIA_API_KEY`          | build.nvidia.com › API keys                                | Worker: live and Previews                  | Put the new key first, then revoke the old one      |
| `AI_GATEWAY_TOKEN`        | AI Gateway "chat" › Settings (Run permission)              | Worker: live and Previews                  | Put the new token first, then delete the old one    |
| `AI_GATEWAY_URL`          | AI Gateway "chat"'s NVIDIA route (as in `.dev.vars` above) | Worker: live and Previews                  | Only changes if the gateway does                    |
| `KEENABLE_API_KEY`        | keenable.ai (free plan, 100,000 searches a month, no card) | Worker: live and Previews                  | Put the new key first, then revoke the old one      |
| Deploy token              | Cloudflare › My Profile › API Tokens (D1 Edit and Workers) | Worker `chat` › Settings › Builds          | Put the new token first, then delete the old one    |
| `CLAUDE_CODE_OAUTH_TOKEN` | `claude setup-token` (expires about Nov 2027)              | GitHub › repo Settings › Secrets › Actions | Reviews fail once the old one expires or is revoked |

### Adding a passkey

To add a passkey while signed out (a new device, or a lost phone that held the only one), this sets a fresh setup code and opens `/setup` with it, without showing the code. For a Preview, use the Preview secret command above and a Preview's address. Chats aren't touched: they belong to the account, not the passkey.

```bash
code=$(openssl rand -hex 24); printf %s "$code" | pnpm wrangler secret put SETUP_CODE && open "https://chat.alecokelberry.workers.dev/setup#$code"
```

Afterwards, turn `/setup` off again by replacing the code with one nobody knows (the sign-in request carries it to the server, so a used code is spent). Don't delete it: Wrangler won't deploy without it.

```bash
openssl rand -hex 24 | tr -d '\n' | pnpm wrangler secret put SETUP_CODE
```

## When live breaks

Look here, in this order:

1. **Issues**: the Worker's Issues page in the Cloudflare dashboard (Workers & Pages › chat › Issues) groups its failures, each with a stack trace and when it last happened.
2. **Logs**: the Worker's Observability tab holds every request's log lines and trace for 7 days (3 until Dec 1). Past 0.5 GB a day, shared with Issues, nothing is recorded until 00:00 UTC, so a gap in the logs can mean the cap was reached.
3. **AI Gateway**: AI › AI Gateway › chat › Logs shows each NVIDIA request with its status, tokens and time, for a reply that failed or hung. It logs metadata only (no message text), so a deleted chat leaves no copy; logs stored before that change stay until cleared by hand (the same page, delete logs).
4. **Workers Builds**: Workers & Pages › chat › Deployments › Builds holds each deploy's build log, for a deploy that failed.
5. **The hourly check** (`.github/workflows/uptime.yml`): it loads the sign-in page every hour, and its runs in GitHub's Actions tab show when live last answered. A failed run emails you. The same workflow runs when Workers Builds finishes a deploy of `main`: a failed build fails the run, so GitHub emails you that live is still on the old version; a good one checks live straight away.

### Roll back a bad deploy

In the dashboard, open Workers & Pages › `chat` › Deployments, pick the last good version's ⋯ menu and choose Rollback (`pnpm wrangler rollback` does the same; any of the last 100 versions). A rollback swaps the code only: the database keeps any migration the bad deploy ran, which is why migrations only add. The next push to `main` deploys again, so fix or revert the bad commit on `main` before anything else lands.

### Restore the database

The database holds accounts, passkeys, settings, usage and the chat list (titles, pins, dates and Search's copy of each message's text). It doesn't hold the messages or attachments: each chat's live in its own agent (a Durable Object), and neither way below brings them back.

- **Time Travel** puts the whole database back to a moment in the last 7 days (Workers Free). It overwrites everything written since, and prints a bookmark to undo it:

  ```sh
  pnpm wrangler d1 time-travel restore chat --timestamp=2026-11-28T09:00:00Z
  ```

- **A backup** is for anything older, or a database that's gone. `pnpm db:export` writes the live one to `backups/` (ignored, never committed; keep it somewhere private), and `pnpm db:export --local` the local one. The live database can't answer queries while it runs (seconds at today's size), so run it when nobody's chatting. To restore, make a new database named `chat`, put its id in `wrangler.jsonc`'s `database_id`, then run the two commands below and deploy. The migrations make the tables, and as the rows go in, the triggers rebuild Search's index.

  ```bash
  pnpm wrangler d1 migrations apply chat --remote
  pnpm wrangler d1 execute chat --remote --file backups/<file>.sql
  ```

## Skills

The skills in `.claude/skills` come stock from upstream (`pnpm skills:update`); `docs/decisions.md` says which and why. The slash-only ones are yours to run. Run `/teach` from a folder outside this repo, since it fills its directory with lessons. `/claude-handoff` (starts a `claude --bg` agent) and `/chief-of-staff` (keeps a wiki wherever you pick) are for your own computer, not cloud threads, and `/software-factory` is vocabulary only.
