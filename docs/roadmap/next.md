# next — 3-6 months

> Themes with sketched-out plans, not yet detailed enough for `now.md`.
> Each theme has a "why now" + the rough shape of what shipping looks like.

---

## Theme 1: Better first-run install story

**Why now:** The fork's wrapper sentinel check fixed the worst case, but the install flow is still fragile (~5s cold start, opaque progress, no recovery diagnostics when it fails).

**Shape:**
- **Progress reporting** — the wrapper currently emits two lines to stderr ("Installing..." / "May take 30-60 seconds"). Replace with structured progress that the Claude Code UI can render (or at least tail meaningfully): per-dep timing, native-build status, hoist verification.
- **Pre-flight check command** — `npx episodic-memory doctor install` runs the full install dry-run + dep verification + sentinel check, returning structured output. Useful for "before you report a bug" diagnostics.
- **Failure recovery hints** — when `npm install` fails, the wrapper's error message should suggest concrete next steps (clear cache, manual `npm install`, file an issue). Today it just says "run manually."
- ~~**Optional dep audit** — 📦 **done** for the embedder: `@huggingface/transformers`, `sharp` and `onnxruntime-web` are gone; `onnxruntime-node` and `@huggingface/tokenizers` run the model ([ort-direct-embeddings.md](../archive/ort-direct-embeddings.md), shipped on `main`; evidence: `src/embeddings.ts`, `src/embedding-model.ts`, `test/embedding-parity.test.ts`, `todo.md` ORT row).~~ (done, PR #106)

**Definition of "done" (rough):** Fresh install on a clean Windows VM completes in ≤90s with visible progress, and `doctor install` catches all known failure modes without false positives.

**Adjacent:** see [focus-areas/developer-experience.md](focus-areas/developer-experience.md).

---

## Theme 2: Search quality experiments

**Why now:** Upstream #74 wants summaries-in-search-results; #46 explores LEANN; both indicate search quality is the most user-visible area where improvements compound. The maintainer has a five-figure index to ground-truth against (12,730 exchanges on the EVO index, 2026-11-14) — a real-world eval set.

**Shape:**
- **Summary-aware ranking** (upstream #74) — ~~📦 **shipped:** summaries inline in search results (default on).~~ (done, v1.5.2) Remaining experiment: summary-level embeddings for ranking weights.
- **Multi-concept aggregation tuning** — `searchMultipleConcepts` exists but the dedup + score-merge logic is heuristic. Try BM25-style reciprocal rank fusion; A/B against current behavior on a held-out query set.
- **LEANN experiment** (upstream #46) — alternative to the exact vector scan in `src/search.ts`. Trade-offs: better recall, lower disk footprint, but adds a non-trivial dep. Feasibility study before commitment.
- **Eval harness** — ~~shipped 2026-11-06 with Recursa: `learn tasks` / `learn solve` / `learn report` measure pass rate per split and tier against real archive addresses, with a held-out 40% `test` split.~~ (done, PRs #24–#26) What is still missing is user-intent labels: the generated tasks ask "which conversation holds this fact", not "find the conversation where I…". Add ≥50 real recall queries on top of the same harness.

**Definition of "done":**
- Eval harness lands with ≥50 labeled queries — **half done**: the graded harness exists (`learn`, archive-graded, held-out split); the ≥50 user-intent queries on top of it do not
- One quality improvement (summary visibility OR rank-fusion) ships with measured improvement on the eval set — **summary visibility 📦 shipped** (`src/search.ts`, `test/search-with-summary.test.ts`); rank-fusion / RRF not started
- LEANN experiment produces a written go/no-go recommendation

**Adjacent:** see [focus-areas/search-quality.md](focus-areas/search-quality.md).

---

## Theme 3: Embedding pipeline modernization

**Why now:** Production embedder is `Xenova/bge-small-en-v1.5` (q8, ORT-direct since the ort-direct embeddings work). Further models (gte-small, mxbai-embed-large) are optional experiments, not the baseline.

**Shape:**
- **Model comparison** — ~~📦 **baseline upgraded** to bge-small-en-v1.5 (ORT-direct).~~ (done, PR #106) **Remaining:** benchmark gte-small, mxbai-embed-large, etc. on the `learn` eval harness; document disk + latency + recall trade-offs.
- **Reversible upgrade** — if a new model wins, the upgrade path needs:
  - Bump `EMBEDDING_VERSION`
  - Re-embed migration runs incrementally per existing pattern in `embedding-migration.ts`
  - Migration progress visible (sync log or doctor command)
  - Per-row stamp tells the search code which embedder produced each vector during the transition window
- **Optional GPU acceleration** — `onnxruntime-node` supports CUDA/Metal/DirectML; explore for users with hardware (this machine has a discrete GPU). Default stays CPU.
- **Late-interaction option** — ColBERT-style late interaction is a different shape than dense retrieval. Adjacent to LEANN exploration above.

**Definition of "done":**
- Comparison report exists with measured numbers (not vibes)
- If model upgrade ships, migration completes on the user's exchange corpus (12,730 rows on the EVO index, 2026-11-14) without manual intervention
- New model passes `test/cosine-similarity.test.ts`-style invariants

**Adjacent:** see [focus-areas/embeddings.md](focus-areas/embeddings.md).

---

## Theme 4: Observability & debugging UX

**Why now:** When something breaks (sync hangs, search returns nothing, hook fails silently), there's no good signal trail. Upstream #45 wants debug logs; the maintainer hit silent failures multiple times in May 2026 (the failure-cache bug, the partial-install bug).

**Shape:**
- **Structured sync log** — ~~**partially 📦 shipped:** background sync stdout/stderr goes to `logs/episodic-memory.log` with rotation (`src/logging.ts`, `rotateSyncLogIfNeeded` in `src/sync-cli.ts`).~~ (done, `bdd520a`) **Remaining:** NDJSON event lines, 7-day retention policy, hook lines merged into the same structured stream (hook errors already land in `sync-errors.log` — 📦 shipped in [now.md](now.md)).
- **`doctor` command expansion** — ~~**mostly 📦 shipped** in default `doctor` / `--json` (`src/doctor.ts`).~~ (done, v1.5.2) **Remaining:** `doctor install`, `doctor sync`, `doctor search`, `doctor embed` subcommands from [focus-areas/observability.md](focus-areas/observability.md).
- **Debug verbosity flag** — `DEBUG=episodic:*` style namespaced logging via the existing `debug` package (already a transitive dep of @modelcontextprotocol/sdk).
- **Metric counters** (optional) — basic counters in a sidecar JSON file: queries served, sync runs, errors. Read by `doctor`. No external telemetry — local-only.

**Definition of "done":**
- After a `× failed` reproduction, `doctor` alone tells you the root cause
- Sync log retains last 7 days reliably
- Debug flag works without code changes

**Adjacent:** see [focus-areas/observability.md](focus-areas/observability.md).

---

## Theme 5: Cross-harness integration polish

**Why now:** v1.3.0 added Codex; cross-harness recall works end-to-end but the edge cases are rough (Codex transcript format quirks, harness detection, summarization fallbacks). Upstream is actively investing here.

**Shape:**
- **Stronger harness detection** — currently inferred from path heuristics; explicit metadata in the archive would be cleaner.
- **Future harness support** — The maintainer uses Aider/Continue occasionally. Could the parser be generalized? Investigate without committing.
- **Cross-harness search ranking** — does a Claude conversation about React + a Codex conversation about React rank correctly? Add an eval case.
- **Summarization fallback chain** — when Claude SDK summary fails, today we silently skip. Better: try Codex, then a text-only extractive fallback, then mark as "needs-summary" for retry.

**Definition of "done":** the user's Codex transcripts indexed cleanly, ranked competitively with Claude conversations, with no manual intervention.

**Adjacent track upstream where possible** — this theme aligns with obra's signaled direction.

---

## Theme 6: Multi-machine awareness (foundation)

**Why now:** The maintainer runs episodic-memory on 2+ Windows desktops + a Mac. Today, each machine has its own siloed index. Even a partial story for "I asked about X on the laptop, find it on the desktop" would be valuable.

This is the smaller foundation; the full sync is [later.md § Theme A](later.md).

**Shape:**
- **Per-machine identity** — stamp each row with a machine tag; queries can optionally filter by machine.
- **Read-only import** — `episodic-memory import <foreign-archive-path>` reads an exported archive from another machine into the local index without re-syncing. One-shot, manual.
- **Export bundle** — `episodic-memory export <output-path>` produces a portable bundle (archive JSONL + DB rows or re-embeddable JSON dump).

**Definition of "done":**
- The user can copy a bundle from machine A to machine B and run `import`, and search-on-B finds A's conversations
- No automatic sync (that's `later`); this is just the foundation

**Adjacent:** see [later.md § Theme A — Multi-machine continuous sync].

---

## Theme 7: Security hardening (continued)

**Why now:** The May 2026 audit closed the `read` tool path-traversal vector. The full threat model deserves a deeper sweep.

**Shape:**
- **Index poisoning analysis** — ~~covered in 📦 **`docs/security.md`** (2026-11+);~~ (done, PR #6) ongoing spot checks on parse/sync paths.
- **Hook-script sandboxing** — trust boundary documented in `docs/security.md`; no code change required.
- ~~**Secret-aware indexing** — 📦 **shipped:** archive copy redaction on by default (`EPISODIC_MEMORY_REDACT_SECRETS=0` opts out); `src/redact.ts`, `src/sync.ts`, `CHANGELOG.md` [1.16.0].~~ (done, PR #132, patterns from a config file in PR #157)
- ~~**MCP read hardening** — 📦 shipped: archive confinement, realpath, byte cap (`src/archive-path.ts`, fork patch `6cadc20`).~~ (done, `6cadc20`, extended in PR #5)
- ~~**Optional MCP token** — 📦 shipped: `EPISODIC_MEMORY_MCP_TOKEN` (`src/mcp-auth.ts`).~~ (done, PR #6)
- **DB at rest** — plaintext; filesystem encryption documented; SQLCipher remains optional/future.

**Definition of "done":** ~~📦 **`docs/security.md`** exists; core mitigations above shipped.~~ (done, PRs #5 and #6) **Remaining:** SQLCipher opt-in if prioritized.

**Adjacent:** see [focus-areas/security-hardening.md](focus-areas/security-hardening.md).

---

## Theme parking lot — not yet "next"

These have come up but aren't ready for promotion:

- **Browser extension surface** — could episodic-memory's index be queried from a browser context? Adjacent to the cross-harness story but a much bigger lift.
- **Long-form summary regeneration** — current summaries are LLM-quality but a year-old summary may not reflect updated convention. Periodic refresh logic?
- **Diff-based incremental embedding** — embeddings are computed per-exchange today; large conversations re-embed often. A diff-aware approach could save compute.
- **Export to Markdown/Obsidian/Logseq** — the user's note-taking workflow uses Obsidian. A "yesterday's notable conversations" digest could land in a vault.
- **Experience composition (EmbodiEvo)** — state-to-outcome lessons, path search on top of `search.ts`, and an adopt/reject-plus-outcome use log. Lives in [later.md Theme H](later.md); not promoted to `next` until the Theme 2 eval harness can measure it. See [focus-areas/experience-composition.md](focus-areas/experience-composition.md).

## See also

- [`now.md`](now.md) — what's queued for 1-3 months
- [`later.md`](later.md) — 6-12+ month vision
- [`focus-areas/`](focus-areas/) — per-theme deep dives
- [`upstream-sync.md`](upstream-sync.md) — staying current with obra's work
