# Focus area: Experience composition (EmbodiEvo-inspired)

> Planning only. This is a fork-specific research theme, not an upstream
> obra signal. It maps useful ideas from EmbodiEvo (arXiv:2612.03276) onto
> modules this repo already has. It does not add a robotics runtime.

Source: Gu, Chen, Hu, Jiang, Zhang, Yi, Zhang, Ge, and Wang, *EmbodiEvo:
Continual Experience Evolution for Self-Improving Embodied Agents*,
arXiv:2612.03276. Abstract: <https://arxiv.org/abs/2612.03276>.

The paper's Compositional Experience Graph uses environment states as
nodes and reusable experiences (the know-how for a state transition) as
edges. Shared nodes are what relate experiences. State-grounded
composition finds a path from the current state to a target state,
chaining experiences that may have come from different tasks. Joint
evolution updates experiences and their links from trajectories and
usage feedback; a separate reviewer checks each proposed edit before it
is applied. Each use is logged as adopted or rejected together with the
downstream outcome; adoption alone is not success. The abstract reports
gains of 9.0%, 5.7%, and 10.0% over the strongest baselines on
EB-Habitat, EB-ALFRED, and EmbodiedCLBench. Those numbers stay with the
paper; they are not targets for this plugin.

Horizon: `later.md` (6–12+ months). Promote items into `next.md` only
when a concrete plan and an eval hook exist. The search-quality eval
harness in `next.md` Theme 2 is the measurement foundation.

## Already in the repo (dropped or narrowed, not scheduled again)

- **Semantic search already exists** and stays the default retrieval
  surface: `searchConversations` and `searchMultipleConcepts` in
  `src/search.ts`, with the MCP / CLI entry points in `src/mcp-tools.ts`,
  `src/mcp-server.ts`, and `src/search-cli.ts`. Path search would sit
  *on top of* this, not replace it.
- **Sessions already become stored lessons** through Recursa:
  `src/learn/learner.ts`, `src/learn/leaf-learner.ts`, and
  `KnowledgeStore` (`src/learn/knowledge-store.ts`) already persist
  procedures, heuristics, decisions, failures, and reflections, with
  `putProcedure`, `refineProcedure`, `addHeuristic`,
  `reinforceHeuristic`, `contradictHeuristic`, `recordFailure`, and
  `createReflection`. The gap is not "learn from past Claude Code
  sessions"; it is representing a lesson as a state-to-outcome
  transition that can be chained.
- **A reviewer already sits in front of a write.** `gateEntry`
  (`src/learn/knowledge-gate.ts`) screens slug, secrets, citations, PII,
  and shape before an entry is stored as a `candidate`.
  `validateCandidate` (`src/learn/validate.ts`) keeps a candidate only
  when a targeted task now passes and no previously passing sampled task
  starts failing. `KnowledgeStore.detectHeuristicConflicts` already
  finds conflicting heuristics. A second general-purpose reviewer is
  not proposed. A later consistency check against *existing* lessons
  can extend those two functions; it is not a new pipeline.
- **Decision accept/reject and procedure success rates already exist**
  inside the learning store: `acceptDecision` / `rejectDecision`,
  `refineProcedure(id, succeeded)`, `reinforceHeuristic` /
  `contradictHeuristic`. Learning-run rejections are appended by
  `addRejection` in `src/learn/learning-db.ts`. None of these is a
  planning-time adopt/reject log for a *recalled* memory paired with the
  downstream outcome of the user task.
- **`later.md` Theme D** already sketches an implicit feedback loop
  that re-ranks search from "which results were used." The EmbodiEvo
  use log is narrower and should feed that theme, not duplicate it:
  record adopted vs rejected at recall time, record whether the task
  then succeeded, and demote memories that keep failing after adoption.
  Adoption is not success.

Topic links (`topic_link` in `src/topic-db.ts`) are a topical graph of
digest units, not a state/experience graph, and are not reused as the
CEG.

## Proposed items

### EE1. State-to-outcome lessons from past sessions

**What.** When Recursa (or a lighter offline pass over the archive)
writes a lesson, represent it as a start state, the reusable know-how,
and an outcome state — so two lessons that share a state can later be
chained. Conversations stay the source; the index schema stays the
source of truth for the raw episode.

**Why.** EmbodiEvo treats an experience as the know-how for a state
transition, and shared states as the relations among experiences
(arXiv:2612.03276). Today's knowledge entries are slugged records, not
transition edges.

**Builds on.** Transcript ingest in `src/indexer.ts` / `src/parser.ts` /
`src/sync.ts`; `KnowledgeStore.putProcedure`, `putEntry`,
`recordFailure`, and `createReflection` (`src/learn/knowledge-store.ts`);
procedure steps already modelled in `ProcedureStep` / `putProcedure`.
Prefer optional observations or fields on an existing procedure or
knowledge entry over a new table, until EE2 needs an explicit edge.

**Scope / phase.** `later` → `next` once the lesson shape is sketched;
effort M.

**Not in scope.** Replacing Recursa or the exchange index. A robotics
or environment-state estimator. Rewriting `models.yaml` or the
summarizer.

### EE2. Path search on top of existing semantic search

**What.** Given a description of the current state and a target state,
find a path of EE1 lessons that connects them, including lessons that
came from different sessions or projects. Return that path as guidance
alongside `searchConversations` hits, not instead of them.

**Why.** State-grounded composition is how EmbodiEvo chains experience
across tasks (arXiv:2612.03276). This repo has hybrid semantic + text
search and no state-to-state path search.

**Builds on.** `searchConversations` / `searchMultipleConcepts`
(`src/search.ts`) to retrieve or ground candidate states and lessons;
`KnowledgeStore.search`, `matchProcedures`, and `lookupFailures`
(`src/learn/knowledge-store.ts`) for the lesson side; EE1 for the graph
those functions would walk. A small in-process path walk is enough;
do not add a graph database.

**Scope / phase.** `later`; effort M. Depends on EE1. Benefits from the
search-quality eval harness in `next.md` Theme 2.

**Not in scope.** Replacing `search.ts`. LEANN or a new embedder (those
live in `next.md` Themes 2–3). Using `topic_link` as the experience
graph.

### EE3. Adopt/reject plus outcome logging, and demotion on repeated failure

**What.** When a recalled conversation, procedure, or lesson is
considered for the current task, record whether it was adopted or
rejected at that moment, and later record whether the task succeeded.
Memories that are repeatedly adopted and then followed by failure can
be demoted in later retrieval (lower rank, or lower procedure success
weight). Adoption alone is not success.

**Why.** EmbodiEvo's experience-use records bind the planning-time
decision to the realized outcome and explicitly do not treat adoption
as evidence of successful execution (arXiv:2612.03276). Theme D's
re-ranker needs this signal; it does not yet specify the adopt/reject
plus outcome pair.

**Builds on.** `KnowledgeStore.refineProcedure`, `reinforceHeuristic`,
`contradictHeuristic`, `acceptDecision`, and `rejectDecision`;
`addRejection` (`src/learn/learning-db.ts`) as a precedent for
append-only rejection records (that one is for learning-run proposal
rejection, not recall-time use); `src/search.ts` result objects as the
thing that was shown; `src/priority.ts` only if a background write is
needed. A new record should point at an exchange id or knowledge entry
name, the session or task, `adopted` | `rejected`, and an outcome
filled in later. Theme D remains the place for the ranker that
consumes this log.

**Scope / phase.** `later`, with a possible promotion to `next` once
Theme 2's eval harness can measure whether demotion helps; effort S–M.
Suggested first item, because EE1 edges and Theme D need the signal.

**Not in scope.** Treating a search hit, or the fact that a tool
returned a result, as an adoption. Replacing Theme D. Telemetry that
leaves the machine. Changing default search ranking before the eval
set exists.

## Suggested order

**EE3 → EE1 → EE2.** No new store, no second reviewer pipeline, no
embodied benchmark harness, no PR against `obra/episodic-memory` unless
the maintainer later chooses to offer a subset upstream.

## See also

- [`../later.md`](../later.md) — Theme H (this focus area) and Theme D
  (personalized retrieval)
- [`../next.md`](../next.md) — Theme 2, search-quality eval harness
- [`../README.md`](../README.md) — roadmap index
