# YTMD

A simple service to get a YouTube video as Markdown.

## Codebases
- `ytmd/`: the service. Bun 1.3.11, TypeScript (strict), Effect v4, Biome, vitest + `@effect/vitest`. Every dependency is pinned to an exact version: add with `bun add --exact`.

### Commands (run in `ytmd/`)
- Install: `bun install`
- Dev server: `bun run dev` (port 2600, http://hel:2600/api/health)
- Test: `bun run test`
- Lint/format: `bun run lint` (check), `bun run format` (fix)
- Typecheck: `bun run typecheck`
- Production build: `bun run build`, then `bun run start` (serves `dist/serve.js` on `PORT`, default 2600)
- Smoke test a running server: `bun scripts/smoke-test.ts http://localhost:<port>` (add a check there for each new feature)

### Docker (run in `ytmd/`)
- Build: `docker build -t ytmd .`
- Compose: `docker compose up -d` (port `YTMD_PORT`, default 2600); `docker compose down`
- Disk on this machine is tight: check `df -h /` before `docker build` and remove your containers and images afterwards (`docker image prune -f` for dangling layers).

CI (`.github/workflows/ci.yml`) runs typecheck, lint and test on every push and pull request, and builds the image and runs the smoke test against it.

### Deploy (run in `ytmd/`)
- Production is the Cloudflare Worker `ytmd` at https://ytmd.misc.page, per `cloudflare.config.ts`. Bun installs, tests and serves locally; the Worker shares every route with the Bun server (`src/routes.ts`), so code reached from there must not use `Bun.*` or `bun:` imports.
- Deploy: `PATH=~/.local/node24/bin:$PATH bun run deploy`. `cf` can't run on Bun, and needs a newer Node than this machine's default.
- Verify: `bun scripts/smoke-test.ts https://ytmd.misc.page`. For about a minute after a deploy some requests may fail with Cloudflare error 1104.
- YouTube refuses the transcript to many Worker invocations ("Sign in to confirm you're not a bot"): 40–60% when first measured, over 90% after a burst of testing, in every region tried. It depends on the invocation's outbound IP, so retrying within a request never helped. Pages that lack it say `transcript: "unavailable"` and aren't cached; the rest are cached for a day. Keep live tests few: they make it worse.

### Bun runtime gotcha
Run vitest through Bun's runtime (`bun --bun vitest`), as the package script does. A bare `vitest` runs under Node, where `Bun.*` and `bun:` imports don't exist.

### Effect
Before writing any Effect code, read `ytmd/node_modules/effect/AGENTS.md` completely and follow its links when needed. For APIs it doesn't cover, search the source in `ytmd/node_modules/effect/src`.

## Agents
- Prefix all commits with the agent's name and model, for example "codex(GPT-6.1-sol): ..." or "claude(opus-5.5): ..."
- Story: if the work involves a story to review, post a link to it when you start and finish working so that it is easier to track work
- Commit after each unit of work, then `git push` straight away without waiting on or reporting its output. The user reads code on GitHub, so nothing should stay only on this machine.
- Links: give every URL served from this machine as `http://hel:<port>/...` (its Tailscale name), so the user can open it from their phone or laptop. Dev servers use ports 2000–2999; 8000+ is reserved for applications.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues (ninest/ytmd). See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` + `docs/adr/`, each created when first needed. See `docs/agents/domain.md`.
