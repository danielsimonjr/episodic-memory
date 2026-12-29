# now — next 1-3 months

> **As of 2026-12-28.** Concrete deliverables with definition-of-done.
> Status markers per [README.md § Status conventions](README.md).

Items here are either shipped on the fork (📦) or actively queued (📋).
Move to 📦 with commit ref when shipped; sweep into CHANGELOG release
section after the next cut.

---

## Shipped (fork-only)

### ~~📦 Self-improving memory (Recursa) — archive-graded eval harness + learner~~ (done, PRs #19–#31)
**Shipped:** 2026-11-06 (Tasks 0–11, see `CHANGELOG.md` [1.7.2] and `todo.md` § Latest shipped)

The archive can now grade itself. `learn tasks` builds `locate` / `recall` / `when` / `multi` questions
from deterministically sampled exchanges at three tiers, stratifies them 60/40 into `train` and a held-out
`test` split, and stores the answer key as an archive address plus a session date range. `learn solve`
grades answers against that address deterministically; `learn report` prints pass rate per split and tier
before and after, calls and USD spent, kept entries, and every rejection with its gate. Everything is off
behind `EPISODIC_MEMORY_LEARN=1`.

This is the eval harness [Theme 2 of `next.md`](next.md#theme-2-search-quality-experiments) asked for,
and the first half of its definition of done: it measures search quality against real archive addresses
rather than a hand-labeled query file. What it does not yet give Theme 2 is *user intent* labels — the
tasks ask "which conversation holds this fact", not "find the conversation where I…". Labeling ≥50 real
recall queries on top of this harness is the remaining work.

Also shipped in the same series: the `skills` MCP tool, the learned-hints block injected at session start,
bootstrapping, a leaf learner with validated edits, a recursive learner with split/merge/reflection and a
held-out final evaluation, `learn approve` with a diff, skill export, and a `doctor` section.

**Left for the owner:** the dual-machine plugin-cache install check, and a live-archive smoke run
(`learn tasks` → `solve` → `bootstrap` → `improve` → `report` → `approve`) to decide whether to turn the
flag on by default on this machine.

### ~~📦 Plugin install hardening for Windows clean machines~~ (done, `443db0e`, extended through `src/deps-health.ts`)
**Shipped:** 2026-05-18 (commit `443db0e`; extended through `src/deps-health.ts`, `cli/ensure-deps.js` through 1.17.0)

The plugin's first-run install workflow couldn't recover from two
common failure modes on Windows: partial `node_modules` extracts and
the `@huggingface/transformers` → `onnxruntime-common` hoist gap. Both
manifested as `× failed` in `/mcp` with `ERR_MODULE_NOT_FOUND` and
required manual `npm install` recovery. Fork now self-heals (sentinel
files, binding repair, install-failure markers, repair lock).

Filed upstream as obra/episodic-memory#95 (upstream equivalents merged in v1.4.2).

### ~~📦 Housekeeping audit: 4 fixes (security + Windows + stdio + tests)~~ (done, `6cadc20`)
**Shipped:** 2026-05-18 (commit `6cadc20`)

Single audit pass against v1.4.1 base:
- **Security:** `read` MCP tool path traversal closed (was: any file Node can read; now: archive-confined `.jsonl` only) — later extended in `src/archive-path.ts` (realpath, size cap)
- **Windows:** `parseConversationFile` was returning `project='unknown'` for every conversation indexed on Windows due to literal `/`-split — fixed with `path.basename(path.dirname(filePath))`
- **stdio:** 5 `console.log` calls in `db.ts` migrations were corrupting MCP JSON-RPC on upgrade — switched to `console.error`
- **Tests:** Added `safeRmSync` helper to handle Windows SQLite WAL cleanup race; wired into affected test files

Net: 6 more tests pass, 0 regressions, 0 npm vulnerabilities, 0 hardcoded secrets / SQL injection / eval / unsafe exec found in the codebase.

### ~~📦 SessionStart sync failures should not be silent (upstream issue #94)~~ (done, v1.5.2)
**Shipped:** v1.5.2 — `cli/sync-hook.js` records hook/sync failures to `sync-errors.log`; hook always exits 0.

**Evidence:** `cli/sync-hook.js`, `src/logging.ts` (`syncErrorsLogPath`), `test/sync-hook-logging.test.ts`, `CHANGELOG.md` (SessionStart hook failures logged).

### ~~📦 `doctor` Windows / install diagnostics~~ (done, v1.5.2; extended through 1.19.x)
**Shipped:** v1.5.2 — default `episodic-memory doctor` and `doctor --json`.

**Evidence:** `src/doctor.ts`, `src/doctor-cli.ts`, `test/doctor.test.ts`, `test/codex-doctor.test.ts`; reports config/archive/index paths, DB size and row counts, `EMBEDDING_VERSION` drift/stale rows, recent `sync-errors.log` lines, plugin `node_modules` sentinel health, embedding model state, Recursa learn section.

**Not shipped (still Theme 1 / observability):** `doctor install` subcommand, `doctor sync` / `doctor search` / `doctor embed` targeted diagnostics.

### ~~📦 Search-result summary visibility (upstream issue #74)~~ (done, v1.5.2)
**Shipped:** v1.5.2 — summaries included in search markdown, MCP JSON, and multi-concept paths by default.

**Evidence:** `src/search.ts` (`EPISODIC_MEMORY_INCLUDE_SUMMARY`, default on), `test/search-with-summary.test.ts`, `test/e2e/env-flags.test.ts`, `CHANGELOG.md` [1.5.2] "Search results include conversation summaries by default".

### ~~📦 Test stability: cold embedding / hook timeouts~~ (done, PR #47; `hookTimeout: 30000` in `vitest.config.ts`)
**Shipped:** 2026-06-23 follow-up + ongoing (`vitest.config.ts`, `test/global-setup.ts`)

`integration.test.ts` and related suites no longer flake on cold embedder load: model pre-warm in `beforeAll` / `global-setup`, `hookTimeout: 30000`, repair re-index test at 60s.

**Evidence:** `vitest.config.ts`, `test/global-setup.ts`, `CHANGELOG.md` (test suite no longer flaky on cold/contended machines), `CLAUDE.md` § Current test state.

---

## Queued (1-3 months)

### 📋 Upstream sync after first batch of obra merges
**Owner:** the maintainer · **ETA:** depends on obra · **Tracking:** [#95](https://github.com/obra/episodic-memory/issues/95) (closed upstream; fork divergence is broader than the original four patches)

The fork has triaged obra v1.4.2–v1.6.0+ in `upstream-triage.md` and ported most fixes as individual PRs. Remaining: owner decisions (sidechain search, extra harnesses), optional upstream items, and ongoing merge hygiene — not a single "drop four patches" merge.

**Definition of done:**
- `upstream-triage.md` reflects current fork behaviour
- Full suite passes after each upstream cherry-pick or selective merge
- `dist/` rebuilt + committed when upstream touches runtime
- Redundant fork-only code reverted when upstream ships equivalents
- `todo.md` + `CHANGELOG.md` updated

---

## Status board (rolling, this quarter)

| Item | Status | Notes |
|---|---|---|
| Self-improving memory (Recursa) | 📦 shipped | flag off; owner smoke + install check pending |
| Plugin install hardening | 📦 shipped | `443db0e` + deps-health evolution |
| Housekeeping audit (4 fixes) | 📦 shipped | `6cadc20` |
| SessionStart silent-fail (#94) | 📦 shipped | `sync-errors.log` + `cli/sync-hook.js` |
| doctor (default + `--json`) | 📦 shipped | no `doctor install` yet |
| Search summary visibility (#74) | 📦 shipped | default on; `EPISODIC_MEMORY_INCLUDE_SUMMARY=0` |
| Test hook / embedding timeouts | 📦 shipped | pre-warm + `hookTimeout: 30000` |
| Upstream sync / port hygiene | 📋 queued | see `upstream-triage.md` |

## What's NOT in `now`

(Things to clarify scope — these belong in `next.md` or `later.md`, not here.)

- LEANN integration (#46) — too speculative for `now`, see `next.md`
- AWS Bedrock support (#44) — fork doesn't need it; track upstream
- Embedding model swap beyond current bge-small — see `next.md` (ORT-direct path 📦 shipped)
- Multi-machine sync — `later.md`

## See also

- [`/todo.md`](../../todo.md) — operational task tracker (more granular than this roadmap)
- [`next.md`](next.md) — what's 3-6 months out
- [`upstream-sync.md`](upstream-sync.md) — how this fork pulls in obra's work