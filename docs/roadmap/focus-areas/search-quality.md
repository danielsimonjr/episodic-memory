# Focus area: Search quality

> Embeddings get you 80%. The remaining 20% is rank fusion, summary
> visibility, multi-concept aggregation, time-decay, and personalization.
> This is where the user-perceived value lives.

## The current search stack

```
user query
    ↓
SearchOptions: { query, mode: 'both', limit: 10, project?, session_id?,
                  git_branch?, after?, before?, concepts? }
    ↓
[ vector branch ]                [ text branch ]
    ↓                                ↓
embedQuery(query)              LIKE '%query%' on user_message + assistant_message
    ↓                                ↓
exact scan (vec_distance_l2)     SELECT with metadata filters
    ↓                                ↓
results (with L2 distance)       results (no relevance score)
    ↓                                ↓
    └────────── merge ──────────────┘
                ↓
        dedup by exchange.id, keep best score
                ↓
        apply optional `concepts` aggregation
                ↓
        return top `limit`
```

## What works well

- **Vector branch** finds semantically related conversations even when
  exact words differ
- **Text branch** catches keyword-exact matches the vector branch misses
- **Hybrid mode (`both`)** is the default and is mostly right
- **Project/session/branch/date filters** correctly narrow the result set
- **Multi-concept aggregation** is a clever way to handle compound queries

## What's lossy today

### 1. Summary-blind results (upstream issue #74) — 📦 shipped

**Shipped:** summaries appear in search markdown, MCP JSON, and multi-concept output by default.

**Evidence:** `src/search.ts` (`includeSummariesInResults`, `EPISODIC_MEMORY_INCLUDE_SUMMARY`, default on), `test/search-with-summary.test.ts`, `CHANGELOG.md` (search results include conversation summaries).

**Remaining (not shipped):** optional `summaryWordCount` field; summary-level embeddings for ranking.

### 2. Text-branch relevance — 📦 FTS5 shipped; LIKE fallback remains

**Shipped:** text mode prefers FTS5 on `exchanges_fts` (`src/db.ts`, `src/search.ts`, `src/fts-query.ts`); multi-word queries use per-word AND (`toFtsQuery`, ported from upstream `4248fe3`).

**Remaining:** tighten score fusion when FTS and vector disagree; retire phrase-only `buildFtsMatchQuery` legacy paths where still used.

### 3. Score fusion is naive

Today: `searchConversations` merges by `id`, keeping the lowest distance
(best score). Better: reciprocal rank fusion or weighted blend.

**Example:** result A is rank 1 in vector branch (score 0.1), rank 5 in
text branch (score 1.0). Result B is rank 3 in vector (score 0.5), rank
1 in text (score 0.5). Today A wins (lower min distance). RRF (k=60):

- A: 1/(60+1) + 1/(60+5) = 0.0164 + 0.0154 = 0.0318
- B: 1/(60+3) + 1/(60+1) = 0.0159 + 0.0164 = 0.0323

B wins. The right answer depends on the corpus.

**Fix:** implement RRF, A/B against current behavior on the eval set.

### 4. Multi-concept aggregation is heuristic

`searchMultipleConcepts` (in `src/search.ts`) runs N separate queries
and aggregates results. The aggregation logic combines scores in a
hand-tuned way.

This works reasonably well, but:

- No measurement against alternatives
- Tied results break in unintuitive ways
- Doesn't take advantage of cross-concept reinforcement (a result that
  matches ALL concepts should beat one that matches only the
  highest-weighted)

**Fix:** experiment with score-product (×) vs score-sum (+) vs
log-likelihood under a held-out eval set. Likely modest improvements.

### 5. No time-decay

A conversation from 2 days ago about "the auth bug" should typically
outrank a 6-month-old conversation about the same topic, all else
equal. Today neither query branch knows about time.

**Fix:** add a configurable decay factor to scores:

```ts
score_final = score_raw * exp(-age_days / half_life)
```

Half-life 60 days (configurable). Off by default for backwards
compatibility; opt-in via `SearchOptions.timeDecay`.

### 6. No project graph

When two projects share a parent dir, share a git branch, or
frequently exchange exchanges, they're probably related. Search could
boost results from related projects when the current cwd matches one
of them.

**Fix:** future work. Requires building the project-relationship graph
(cwd overlap, commit-author overlap, archive_path prefix overlap).
Logged for `later.md`.

## The eval-driven approach

None of the above improvements should ship without **measured impact**
on a real query set.

**Status (2026-11-06): the harness exists.** The Recursa feature
(`EPISODIC_MEMORY_LEARN=1`, `episodic-memory learn`) turned the archive into a
graded benchmark: `learn tasks` writes `locate` / `recall` / `when` / `multi`
questions from deterministically sampled exchanges at three tiers, stratified
60/40 into a `train` split and a held-out `test` split; `learn solve` grades a
solver's answer against the exchange it was drawn from and the session's date
range; `learn report` prints the pass rate per split and tier, turns and USD per
task, before and after. That is the "≥50 labeled queries, recall@k against real
addresses" line item from
[focus-areas/embeddings.md § Phase 1](embeddings.md#phase-1-eval-harness-prerequisite-for-everything-else),
built from the archive rather than from a hand-written query file.

What it does **not** give you yet: user-intent labels. The tasks ask "which
conversation holds this fact", which is close to but not the same as "find the
conversation where I…". Before a rank-fusion or time-decay experiment is judged
on it, add a set of real recall queries and score them alongside the generated
tasks.

Suggested experiment order (each runs against that eval set):

1. **Baseline** — current code, current model: `learn tasks`, then
   `learn solve --split train` and `learn solve --split test` for the two
   numbers every later change is compared against
2. **+ Summary visibility** — 📦 shipped; measure lift on `learn` harness when ready
3. **+ FTS5 + RRF fusion** — should be +2-5 points recall@5 on
   keyword-shaped queries; might hurt semantic-shaped ones
4. **+ Time-decay (opt-in)** — measure separately; likely small but
   user-relevant
5. **Combined** — verify they compose without interfering

## The downstream impact

When search quality improves, the agent behavior changes:

- **Fewer `read` calls** — agents need less context if the search
  result is more complete (the summary visibility fix is mostly about
  this)
- **Faster sessions** — finding the right past conversation in 1 query
  instead of 3
- **Better recall triggers** — the upstream "skill description" work
  (v1.4.0) and search quality compound; better search makes the skill
  more likely to actually help

## Things NOT to change

- **The result schema beyond `summary`** — agents already depend on the
  current shape. Add fields, don't rename or remove.
- **Default `mode: 'both'`** — works for the most user queries.
- **The `limit: 10` default** — tested to be roughly right.
- **The `archive_path` semantics** — used by the `read` tool boundary
  check.

## See also

- [`../next.md`](../next.md) § Theme 2 — Search quality experiments
- [`embeddings.md`](embeddings.md) — the upstream of all search quality
- [upstream #74](https://github.com/obra/episodic-memory/issues/74) — summary visibility
- [upstream #46](https://github.com/obra/episodic-memory/issues/46) — LEANN exploration
