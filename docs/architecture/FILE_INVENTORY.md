<!-- repo-map:no-verification -->
<!-- GENERATED FILE -- do not edit by hand.
     Regenerate with `repo-tools map`. -->

# Complete File Inventory

This report lists each source file that the map census finds, with a disposition. The census reads the files that git tracks. Outside a git work tree, it walks the folder. The census skips tool state, dependency folders and build output (for example `.git/`, `node_modules/`, `dist/` and `target/`), and `obj/` and `bin/` for C#.

**Language**: typescript

**Total files**: 355

## Disposition counts

| Disposition | Count | Meaning |
| --- | --: | --- |
| `reachable` | 57 | A `src`-area file that an entry root reaches. |
| `build-entry` | 4 | A `src`-area file that is an entry root, or an ambient `.d.ts` file that the compiler reads. |
| `test-only` | 46 | A `src`-area file that only a test reaches. |
| `orphan` | 15 | A `src`-area file that nothing reaches. Delete it, or wire it to a root. |
| `test` | 226 | A file in a `test/` or `tests/` folder, or a `*.test.ts` or `*.spec.ts` file. |
| `tool` | 5 | A file in a `tools/` or `scripts/` folder outside `src/`. |
| `config` | 2 | A `*.config.*` file of TypeScript or JavaScript. |
| `example` | 0 | A file in `examples/` or `docs/`. |
| `bench` | 0 | A file in `bench/` or `benchmarks/`, or a `*.bench.*` file. |
| **Total** | **355** | |

## Per-area counts

| Area | Files |
| --- | --: |
| `config` | 2 |
| `src` | 122 |
| `tests` | 226 |
| `tools` | 5 |

## Per-package counts

| Package | Files |
| --- | --: |
| `(root)` | 241 |
| `episodic-memory` | 114 |

## All files

| File | Package | Area | Disposition | Lines |
| --- | --- | --- | --- | --: |
| `cli/digest-hook.js` | (root) | src | orphan | 96 |
| `cli/ensure-deps.js` | (root) | src | test-only | 432 |
| `cli/episodic-memory.js` | (root) | src | orphan | 127 |
| `cli/forward-child.js` | (root) | src | orphan | 60 |
| `cli/index-conversations.js` | (root) | src | orphan | 165 |
| `cli/mcp-server-wrapper.js` | (root) | src | orphan | 106 |
| `cli/search-conversations.js` | (root) | src | orphan | 8 |
| `cli/sync-hook.js` | (root) | src | orphan | 212 |
| `scripts/claude-e2e.js` | (root) | tools | tool | 253 |
| `scripts/codex-e2e.js` | (root) | tools | tool | 374 |
| `scripts/cpu-class.mjs` | (root) | tools | tool | 54 |
| `scripts/generate-version.js` | (root) | tools | tool | 16 |
| `scripts/parity-vectors.mjs` | (root) | tools | tool | 64 |
| `src/api-endpoint.ts` | episodic-memory | src | reachable | 60 |
| `src/archive-path.ts` | episodic-memory | src | reachable | 234 |
| `src/backfill-cli.ts` | episodic-memory | src | orphan | 105 |
| `src/backfill.ts` | episodic-memory | src | test-only | 164 |
| `src/claude-bin.ts` | episodic-memory | src | reachable | 233 |
| `src/cli-usage.ts` | episodic-memory | src | test-only | 28 |
| `src/codex-hook-trust.ts` | episodic-memory | src | test-only | 167 |
| `src/codex-support.ts` | episodic-memory | src | reachable | 66 |
| `src/constants.ts` | episodic-memory | src | reachable | 96 |
| `src/content-text.ts` | episodic-memory | src | reachable | 33 |
| `src/credential-env.ts` | episodic-memory | src | reachable | 40 |
| `src/db.ts` | episodic-memory | src | reachable | 740 |
| `src/deferral.ts` | episodic-memory | src | reachable | 72 |
| `src/deps-health.ts` | episodic-memory | src | test-only | 174 |
| `src/derived-text.ts` | episodic-memory | src | reachable | 142 |
| `src/digest-compress.ts` | episodic-memory | src | test-only | 152 |
| `src/digest-db.ts` | episodic-memory | src | reachable | 306 |
| `src/digest-inject.ts` | episodic-memory | src | reachable | 62 |
| `src/digest-job.ts` | episodic-memory | src | test-only | 213 |
| `src/digest-phase.ts` | episodic-memory | src | test-only | 29 |
| `src/digest-prompts.ts` | episodic-memory | src | test-only | 122 |
| `src/digest-tool.ts` | episodic-memory | src | reachable | 68 |
| `src/digest-validate.ts` | episodic-memory | src | reachable | 107 |
| `src/doctor-cli.ts` | episodic-memory | src | orphan | 88 |
| `src/doctor-learn.ts` | episodic-memory | src | test-only | 306 |
| `src/doctor.ts` | episodic-memory | src | test-only | 518 |
| `src/embedding-migration.ts` | episodic-memory | src | reachable | 198 |
| `src/embedding-model.ts` | episodic-memory | src | reachable | 333 |
| `src/embedding-stack.ts` | episodic-memory | src | reachable | 127 |
| `src/embeddings.ts` | episodic-memory | src | reachable | 261 |
| `src/exclusion-marker.ts` | episodic-memory | src | reachable | 120 |
| `src/fs-retry.ts` | episodic-memory | src | reachable | 46 |
| `src/fts-query.ts` | episodic-memory | src | reachable | 14 |
| `src/gpu-reservation.ts` | episodic-memory | src | reachable | 116 |
| `src/incremental-copy.ts` | episodic-memory | src | test-only | 101 |
| `src/index-cli.ts` | episodic-memory | src | build-entry | 306 |
| `src/index.ts` | episodic-memory | src | build-entry | 10 |
| `src/indexer.ts` | episodic-memory | src | reachable | 479 |
| `src/learn-cli.ts` | episodic-memory | src | orphan | 103 |
| `src/learn/agent-backend.ts` | episodic-memory | src | test-only | 153 |
| `src/learn/agent-runner.ts` | episodic-memory | src | test-only | 657 |
| `src/learn/bootstrap.ts` | episodic-memory | src | test-only | 858 |
| `src/learn/cited-ids.ts` | episodic-memory | src | test-only | 267 |
| `src/learn/cli-main.ts` | episodic-memory | src | test-only | 918 |
| `src/learn/entry-order.ts` | episodic-memory | src | test-only | 57 |
| `src/learn/export.ts` | episodic-memory | src | test-only | 406 |
| `src/learn/grade.ts` | episodic-memory | src | test-only | 340 |
| `src/learn/knowledge-db.ts` | episodic-memory | src | test-only | 341 |
| `src/learn/knowledge-gate.ts` | episodic-memory | src | test-only | 191 |
| `src/learn/knowledge-store.ts` | episodic-memory | src | reachable | 1893 |
| `src/learn/leaf-learner.ts` | episodic-memory | src | test-only | 505 |
| `src/learn/learn-config.ts` | episodic-memory | src | reachable | 175 |
| `src/learn/learn-handlers.ts` | episodic-memory | src | test-only | 285 |
| `src/learn/learn-inject.ts` | episodic-memory | src | reachable | 291 |
| `src/learn/learn-lock.ts` | episodic-memory | src | test-only | 175 |
| `src/learn/learned-block.ts` | episodic-memory | src | test-only | 78 |
| `src/learn/learned-text-screen.ts` | episodic-memory | src | reachable | 206 |
| `src/learn/learner.ts` | episodic-memory | src | test-only | 1330 |
| `src/learn/learning-db.ts` | episodic-memory | src | test-only | 536 |
| `src/learn/learning-store.ts` | episodic-memory | src | test-only | 123 |
| `src/learn/pii-redactor.ts` | episodic-memory | src | reachable | 60 |
| `src/learn/prng.ts` | episodic-memory | src | test-only | 25 |
| `src/learn/prompts.ts` | episodic-memory | src | test-only | 505 |
| `src/learn/report.ts` | episodic-memory | src | test-only | 317 |
| `src/learn/sdk-tools.ts` | episodic-memory | src | test-only | 291 |
| `src/learn/semaphore.ts` | episodic-memory | src | test-only | 163 |
| `src/learn/skills-tool.ts` | episodic-memory | src | reachable | 168 |
| `src/learn/solver.ts` | episodic-memory | src | test-only | 447 |
| `src/learn/tasks.ts` | episodic-memory | src | test-only | 522 |
| `src/learn/types.ts` | episodic-memory | src | reachable | 229 |
| `src/learn/usage.ts` | episodic-memory | src | test-only | 112 |
| `src/learn/validate.ts` | episodic-memory | src | test-only | 349 |
| `src/lockfile.ts` | episodic-memory | src | reachable | 197 |
| `src/logging.ts` | episodic-memory | src | reachable | 123 |
| `src/markdown-html.ts` | episodic-memory | src | reachable | 1059 |
| `src/mcp-auth.ts` | episodic-memory | src | reachable | 68 |
| `src/mcp-schemas.ts` | episodic-memory | src | reachable | 274 |
| `src/mcp-server.ts` | episodic-memory | src | build-entry | 163 |
| `src/mcp-tools.ts` | episodic-memory | src | reachable | 178 |
| `src/model-cli.ts` | episodic-memory | src | orphan | 75 |
| `src/models-file.ts` | episodic-memory | src | reachable | 289 |
| `src/models.ts` | episodic-memory | src | reachable | 144 |
| `src/node-floor.ts` | episodic-memory | src | build-entry | 43 |
| `src/ollama-backend.ts` | episodic-memory | src | reachable | 319 |
| `src/orphan-reaper.ts` | episodic-memory | src | test-only | 56 |
| `src/parser.ts` | episodic-memory | src | reachable | 554 |
| `src/paths.ts` | episodic-memory | src | reachable | 244 |
| `src/priority.ts` | episodic-memory | src | reachable | 46 |
| `src/prune.ts` | episodic-memory | src | reachable | 116 |
| `src/redact.ts` | episodic-memory | src | reachable | 325 |
| `src/reentrancy.ts` | episodic-memory | src | reachable | 25 |
| `src/search-cli.ts` | episodic-memory | src | orphan | 137 |
| `src/search.ts` | episodic-memory | src | reachable | 639 |
| `src/show-cli.ts` | episodic-memory | src | orphan | 67 |
| `src/show.ts` | episodic-memory | src | reachable | 1018 |
| `src/sqlite.ts` | episodic-memory | src | reachable | 357 |
| `src/stats-cli.ts` | episodic-memory | src | orphan | 36 |
| `src/stats.ts` | episodic-memory | src | test-only | 190 |
| `src/summarizer.ts` | episodic-memory | src | reachable | 935 |
| `src/summary-sentinel.ts` | episodic-memory | src | reachable | 32 |
| `src/sync-banner.ts` | episodic-memory | src | test-only | 65 |
| `src/sync-cli.ts` | episodic-memory | src | orphan | 305 |
| `src/sync.ts` | episodic-memory | src | test-only | 650 |
| `src/topic-db.ts` | episodic-memory | src | reachable | 522 |
| `src/topic-format.ts` | episodic-memory | src | reachable | 514 |
| `src/topic-job.ts` | episodic-memory | src | test-only | 310 |
| `src/topic-phase.ts` | episodic-memory | src | test-only | 42 |
| `src/topic-prompts.ts` | episodic-memory | src | test-only | 306 |
| `src/topic-time.ts` | episodic-memory | src | reachable | 42 |
| `src/topic-tool.ts` | episodic-memory | src | reachable | 149 |
| `src/topic-validate.ts` | episodic-memory | src | test-only | 218 |
| `src/types.ts` | episodic-memory | src | reachable | 82 |
| `src/verify.ts` | episodic-memory | src | reachable | 248 |
| `src/win-command.ts` | episodic-memory | src | reachable | 99 |
| `test/agent-sdk-floor.test.ts` | (root) | tests | test | 39 |
| `test/allow-scripts-pin.test.ts` | (root) | tests | test | 15 |
| `test/app-server-stdin-error.test.ts` | (root) | tests | test | 107 |
| `test/archive-path-edges.test.ts` | (root) | tests | test | 67 |
| `test/archive-path.test.ts` | (root) | tests | test | 156 |
| `test/backfill-cli-gpu-reservation.test.ts` | (root) | tests | test | 51 |
| `test/backfill-gpu-reservation.test.ts` | (root) | tests | test | 125 |
| `test/backfill.test.ts` | (root) | tests | test | 122 |
| `test/claude-auth-deferral.test.ts` | (root) | tests | test | 225 |
| `test/claude-bin-deferral.test.ts` | (root) | tests | test | 198 |
| `test/claude-bin.test.ts` | (root) | tests | test | 230 |
| `test/claude-e2e-script.test.ts` | (root) | tests | test | 25 |
| `test/cli-forward.test.ts` | (root) | tests | test | 174 |
| `test/cli-usage.test.ts` | (root) | tests | test | 34 |
| `test/codex-doctor.test.ts` | (root) | tests | test | 154 |
| `test/codex-e2e-script.test.ts` | (root) | tests | test | 24 |
| `test/codex-hook-trust.test.ts` | (root) | tests | test | 34 |
| `test/codex-plugin.test.ts` | (root) | tests | test | 89 |
| `test/codex-skills.test.ts` | (root) | tests | test | 50 |
| `test/codex-support-extra.test.ts` | (root) | tests | test | 25 |
| `test/codex-support.test.ts` | (root) | tests | test | 31 |
| `test/codex-transcripts.test.ts` | (root) | tests | test | 288 |
| `test/constants.test.ts` | (root) | tests | test | 62 |
| `test/content-text.test.ts` | (root) | tests | test | 47 |
| `test/cosine-similarity.test.ts` | (root) | tests | test | 30 |
| `test/cpu-class.test.ts` | (root) | tests | test | 27 |
| `test/cross-harness-recall.test.ts` | (root) | tests | test | 86 |
| `test/dangling-project-link.test.ts` | (root) | tests | test | 145 |
| `test/db-helpers.test.ts` | (root) | tests | test | 102 |
| `test/db.test.ts` | (root) | tests | test | 123 |
| `test/deps-health.test.ts` | (root) | tests | test | 275 |
| `test/derived-text.test.ts` | (root) | tests | test | 164 |
| `test/digest-compress.test.ts` | (root) | tests | test | 213 |
| `test/digest-db.test.ts` | (root) | tests | test | 153 |
| `test/digest-gpu-reservation.test.ts` | (root) | tests | test | 247 |
| `test/digest-hook.test.ts` | (root) | tests | test | 423 |
| `test/digest-inject.test.ts` | (root) | tests | test | 106 |
| `test/digest-job.test.ts` | (root) | tests | test | 158 |
| `test/digest-mcp.test.ts` | (root) | tests | test | 127 |
| `test/digest-model-label.test.ts` | (root) | tests | test | 89 |
| `test/digest-prompt-budget.test.ts` | (root) | tests | test | 105 |
| `test/digest-prompts.test.ts` | (root) | tests | test | 77 |
| `test/digest-validate.test.ts` | (root) | tests | test | 93 |
| `test/doctor.test.ts` | (root) | tests | test | 428 |
| `test/e2e/cases.ts` | (root) | tests | test | 153 |
| `test/e2e/cli-flags.test.ts` | (root) | tests | test | 342 |
| `test/e2e/coverage.test.ts` | (root) | tests | test | 536 |
| `test/e2e/env-flags.test.ts` | (root) | tests | test | 843 |
| `test/e2e/env-learn-topics.test.ts` | (root) | tests | test | 433 |
| `test/e2e/fake-proc-lister.mjs` | (root) | tests | test | 62 |
| `test/e2e/harness.ts` | (root) | tests | test | 1104 |
| `test/e2e/hooks.test.ts` | (root) | tests | test | 399 |
| `test/e2e/install-versions.test.ts` | (root) | tests | test | 23 |
| `test/e2e/isolation.ts` | (root) | tests | test | 86 |
| `test/e2e/learn.test.ts` | (root) | tests | test | 496 |
| `test/e2e/lifecycle.test.ts` | (root) | tests | test | 607 |
| `test/e2e/mcp.test.ts` | (root) | tests | test | 767 |
| `test/e2e/smoke.test.ts` | (root) | tests | test | 414 |
| `test/embedding-migration-helpers.test.ts` | (root) | tests | test | 57 |
| `test/embedding-migration.test.ts` | (root) | tests | test | 222 |
| `test/embedding-model.test.ts` | (root) | tests | test | 208 |
| `test/embedding-parity.test.ts` | (root) | tests | test | 88 |
| `test/embedding-stack.test.ts` | (root) | tests | test | 117 |
| `test/embeddings-format.test.ts` | (root) | tests | test | 35 |
| `test/embeddings-unavailable.test.ts` | (root) | tests | test | 41 |
| `test/ensure-deps-prune.test.ts` | (root) | tests | test | 272 |
| `test/ensure-deps-repair.test.ts` | (root) | tests | test | 430 |
| `test/exchange-vectors.test.ts` | (root) | tests | test | 374 |
| `test/exclude-nested.test.ts` | (root) | tests | test | 124 |
| `test/global-setup.test.ts` | (root) | tests | test | 18 |
| `test/global-setup.ts` | (root) | tests | test | 15 |
| `test/gpu-reservation.test.ts` | (root) | tests | test | 186 |
| `test/helpers/forbid-modules.mjs` | (root) | tests | test | 40 |
| `test/helpers/model-names.ts` | (root) | tests | test | 164 |
| `test/hooks.test.ts` | (root) | tests | test | 41 |
| `test/incremental-copy.test.ts` | (root) | tests | test | 93 |
| `test/incremental-indexing.test.ts` | (root) | tests | test | 108 |
| `test/index-archive-redaction.test.ts` | (root) | tests | test | 124 |
| `test/index-cli-args.test.ts` | (root) | tests | test | 221 |
| `test/index-cli-sync-lock.test.ts` | (root) | tests | test | 115 |
| `test/index-honours-marker.test.ts` | (root) | tests | test | 348 |
| `test/indexer-db-close.test.ts` | (root) | tests | test | 84 |
| `test/ingest-redaction.test.ts` | (root) | tests | test | 114 |
| `test/integration.test.ts` | (root) | tests | test | 253 |
| `test/learn/agent-backend.test.ts` | (root) | tests | test | 293 |
| `test/learn/agent-runner.test.ts` | (root) | tests | test | 691 |
| `test/learn/bootstrap.test.ts` | (root) | tests | test | 927 |
| `test/learn/cited-ids.test.ts` | (root) | tests | test | 211 |
| `test/learn/entry-order.test.ts` | (root) | tests | test | 62 |
| `test/learn/export.test.ts` | (root) | tests | test | 557 |
| `test/learn/grade.test.ts` | (root) | tests | test | 249 |
| `test/learn/knowledge-db.test.ts` | (root) | tests | test | 314 |
| `test/learn/knowledge-gate.test.ts` | (root) | tests | test | 371 |
| `test/learn/knowledge-store-write-lock.test.ts` | (root) | tests | test | 88 |
| `test/learn/knowledge-store.test.ts` | (root) | tests | test | 604 |
| `test/learn/leaf-learner.test.ts` | (root) | tests | test | 606 |
| `test/learn/learn-cli.test.ts` | (root) | tests | test | 786 |
| `test/learn/learn-config.test.ts` | (root) | tests | test | 185 |
| `test/learn/learn-handlers.test.ts` | (root) | tests | test | 324 |
| `test/learn/learn-inject.test.ts` | (root) | tests | test | 310 |
| `test/learn/learn-lock.test.ts` | (root) | tests | test | 165 |
| `test/learn/learn-needs-model.test.ts` | (root) | tests | test | 22 |
| `test/learn/learn-option-refusal.test.ts` | (root) | tests | test | 26 |
| `test/learn/learned-block.test.ts` | (root) | tests | test | 146 |
| `test/learn/learned-text-screen.test.ts` | (root) | tests | test | 369 |
| `test/learn/learner.test.ts` | (root) | tests | test | 746 |
| `test/learn/learning-db.test.ts` | (root) | tests | test | 290 |
| `test/learn/learning-store.test.ts` | (root) | tests | test | 271 |
| `test/learn/prng.test.ts` | (root) | tests | test | 42 |
| `test/learn/prompts.test.ts` | (root) | tests | test | 261 |
| `test/learn/relay-challenger.test.ts` | (root) | tests | test | 46 |
| `test/learn/relay-findings.test.ts` | (root) | tests | test | 98 |
| `test/learn/relay-task4-findings.test.ts` | (root) | tests | test | 168 |
| `test/learn/relay-task5-findings.test.ts` | (root) | tests | test | 91 |
| `test/learn/relay-task6-findings.test.ts` | (root) | tests | test | 144 |
| `test/learn/relay-task7-findings.test.ts` | (root) | tests | test | 34 |
| `test/learn/relay-task8-challenger.test.ts` | (root) | tests | test | 368 |
| `test/learn/relay-task9-findings.test.ts` | (root) | tests | test | 385 |
| `test/learn/report.test.ts` | (root) | tests | test | 299 |
| `test/learn/sdk-tools.test.ts` | (root) | tests | test | 233 |
| `test/learn/semaphore.test.ts` | (root) | tests | test | 115 |
| `test/learn/skills-tool.test.ts` | (root) | tests | test | 233 |
| `test/learn/solver.test.ts` | (root) | tests | test | 823 |
| `test/learn/tasks.test.ts` | (root) | tests | test | 469 |
| `test/learn/validate.test.ts` | (root) | tests | test | 473 |
| `test/lockfile.test.ts` | (root) | tests | test | 163 |
| `test/logging-append.test.ts` | (root) | tests | test | 27 |
| `test/logging.test.ts` | (root) | tests | test | 73 |
| `test/markdown-html.test.ts` | (root) | tests | test | 418 |
| `test/mcp-auth.test.ts` | (root) | tests | test | 34 |
| `test/mcp-protocol.test.ts` | (root) | tests | test | 345 |
| `test/mcp-read-redaction.test.ts` | (root) | tests | test | 48 |
| `test/mcp-schemas.test.ts` | (root) | tests | test | 66 |
| `test/mcp-tools.test.ts` | (root) | tests | test | 154 |
| `test/model-names.test.ts` | (root) | tests | test | 214 |
| `test/models-file.test.ts` | (root) | tests | test | 225 |
| `test/models-opt-in.test.ts` | (root) | tests | test | 189 |
| `test/models.test.ts` | (root) | tests | test | 257 |
| `test/multi-concept.test.ts` | (root) | tests | test | 68 |
| `test/no-native-sqlite.test.ts` | (root) | tests | test | 33 |
| `test/node-floor.test.ts` | (root) | tests | test | 55 |
| `test/ollama-backend.test.ts` | (root) | tests | test | 101 |
| `test/ollama-own-gpu.test.ts` | (root) | tests | test | 81 |
| `test/ollama-plain-reply.test.ts` | (root) | tests | test | 55 |
| `test/ollama-unavailable.test.ts` | (root) | tests | test | 244 |
| `test/orphan-reaper.test.ts` | (root) | tests | test | 65 |
| `test/oversized-message-guard.test.ts` | (root) | tests | test | 136 |
| `test/parser-exchange-id.test.ts` | (root) | tests | test | 55 |
| `test/parser-tool-result.test.ts` | (root) | tests | test | 43 |
| `test/parser.test.ts` | (root) | tests | test | 141 |
| `test/paths-no-create.test.ts` | (root) | tests | test | 42 |
| `test/paths.test.ts` | (root) | tests | test | 120 |
| `test/priority.test.ts` | (root) | tests | test | 48 |
| `test/prune.test.ts` | (root) | tests | test | 197 |
| `test/query-prefix.test.ts` | (root) | tests | test | 19 |
| `test/real-sdk-guard.test.ts` | (root) | tests | test | 45 |
| `test/real-sdk-guard.ts` | (root) | tests | test | 33 |
| `test/redact-columns.test.ts` | (root) | tests | test | 111 |
| `test/redact-config.test.ts` | (root) | tests | test | 265 |
| `test/redact-families.test.ts` | (root) | tests | test | 164 |
| `test/redact-patterns.test.ts` | (root) | tests | test | 44 |
| `test/reentrancy.test.ts` | (root) | tests | test | 42 |
| `test/runtime-imports.test.ts` | (root) | tests | test | 109 |
| `test/search-agent-template.test.ts` | (root) | tests | test | 162 |
| `test/search-embeddings-unavailable.test.ts` | (root) | tests | test | 124 |
| `test/search-format-shared-lines.test.ts` | (root) | tests | test | 57 |
| `test/search-interleave.test.ts` | (root) | tests | test | 29 |
| `test/search-metadata-filters.test.ts` | (root) | tests | test | 299 |
| `test/search-text-row-similarity.test.ts` | (root) | tests | test | 114 |
| `test/search-with-summary.test.ts` | (root) | tests | test | 107 |
| `test/security-speed-helpers.test.ts` | (root) | tests | test | 71 |
| `test/setup-env.ts` | (root) | tests | test | 27 |
| `test/show.test.ts` | (root) | tests | test | 380 |
| `test/sqlite-adapter.test.ts` | (root) | tests | test | 356 |
| `test/stats-format.test.ts` | (root) | tests | test | 29 |
| `test/stats.test.ts` | (root) | tests | test | 165 |
| `test/summarizer-all-chunks-fail.test.ts` | (root) | tests | test | 74 |
| `test/summarizer-api-env.test.ts` | (root) | tests | test | 100 |
| `test/summarizer-backend-off.test.ts` | (root) | tests | test | 42 |
| `test/summarizer-claude-path.test.ts` | (root) | tests | test | 187 |
| `test/summarizer-gpu-reservation.test.ts` | (root) | tests | test | 119 |
| `test/summarizer-ollama-fallback.test.ts` | (root) | tests | test | 83 |
| `test/summarizer-options.test.ts` | (root) | tests | test | 393 |
| `test/summarizer-prompt-budget.test.ts` | (root) | tests | test | 72 |
| `test/summarizer-text.test.ts` | (root) | tests | test | 44 |
| `test/summary-sentinel.test.ts` | (root) | tests | test | 21 |
| `test/sync-banner.test.ts` | (root) | tests | test | 84 |
| `test/sync-cli-args.test.ts` | (root) | tests | test | 49 |
| `test/sync-cli-disable-auto-sync.test.ts` | (root) | tests | test | 84 |
| `test/sync-cli-lock.test.ts` | (root) | tests | test | 46 |
| `test/sync-cli-reentrancy.test.ts` | (root) | tests | test | 35 |
| `test/sync-copy-retry.test.ts` | (root) | tests | test | 236 |
| `test/sync-embeddings-unavailable.test.ts` | (root) | tests | test | 124 |
| `test/sync-empty-summary-audit.test.ts` | (root) | tests | test | 103 |
| `test/sync-gpu-reservation.test.ts` | (root) | tests | test | 142 |
| `test/sync-helpers.test.ts` | (root) | tests | test | 41 |
| `test/sync-hook-deps-order.test.ts` | (root) | tests | test | 104 |
| `test/sync-hook-gpu-reservation.test.ts` | (root) | tests | test | 118 |
| `test/sync-hook-learn-pids.test.ts` | (root) | tests | test | 151 |
| `test/sync-hook-logging.test.ts` | (root) | tests | test | 27 |
| `test/sync-incremental-and-db.test.ts` | (root) | tests | test | 187 |
| `test/sync-marker-scan.test.ts` | (root) | tests | test | 326 |
| `test/sync-pending-and-legacy-retry.test.ts` | (root) | tests | test | 177 |
| `test/sync-run-log.test.ts` | (root) | tests | test | 81 |
| `test/sync-session-id.test.ts` | (root) | tests | test | 14 |
| `test/sync-skip-summaries.test.ts` | (root) | tests | test | 91 |
| `test/sync-summary-retry.test.ts` | (root) | tests | test | 110 |
| `test/sync.test.ts` | (root) | tests | test | 245 |
| `test/test-env.test.ts` | (root) | tests | test | 30 |
| `test/test-env.ts` | (root) | tests | test | 37 |
| `test/test-indexer.ts` | (root) | tests | test | 45 |
| `test/test-utils.ts` | (root) | tests | test | 130 |
| `test/text-search-multiword.test.ts` | (root) | tests | test | 109 |
| `test/tool-calls-cascade.test.ts` | (root) | tests | test | 125 |
| `test/topic-db.test.ts` | (root) | tests | test | 338 |
| `test/topic-format.test.ts` | (root) | tests | test | 379 |
| `test/topic-job.test.ts` | (root) | tests | test | 570 |
| `test/topic-phase.test.ts` | (root) | tests | test | 102 |
| `test/topic-prompts.test.ts` | (root) | tests | test | 670 |
| `test/topic-tool.test.ts` | (root) | tests | test | 492 |
| `test/topic-validate.test.ts` | (root) | tests | test | 371 |
| `test/vanished-transcript.test.ts` | (root) | tests | test | 119 |
| `test/vector-search-filters.test.ts` | (root) | tests | test | 138 |
| `test/verify.test.ts` | (root) | tests | test | 328 |
| `test/version-consistency.test.ts` | (root) | tests | test | 30 |
| `test/win-command.test.ts` | (root) | tests | test | 60 |
| `vitest.config.ts` | (root) | config | config | 28 |
| `vitest.e2e.config.ts` | (root) | config | config | 22 |

## Skipped links

Links (symbolic links and junctions) that the census did not follow. A link can point to another repository, so no file behind a link is in this inventory or in the graph.

_None._

## Warnings

- package.json entry './cli/search-conversations' did not resolve to a known source file. The entry is ignored.
- package.json entry './cli/mcp-server' did not resolve to a known source file. The entry is ignored.
