# Documentation index

Every active document in `docs/`, and where the completed ones went.

## Reference

| Document | Content |
|---|---|
| [SCHEMA.md](SCHEMA.md) | Database tables and columns |
| [CODEX.md](CODEX.md) | Codex install, trust state, troubleshooting, E2E workflow |
| [security.md](security.md) | Threat model and mitigations |
| [architecture/](architecture/) | Design set: OVERVIEW, ARCHITECTURE, COMPONENTS, DATAFLOW, LEARN, API, plus generated reports |
| [code-docs/](code-docs/) | Doc-comment coverage report |

Regenerate the architecture set with `repo-tools map . --out=docs/architecture`.
Check it with `repo-tools check . --docs=docs/architecture`.

## Roadmap

See [roadmap/README.md](roadmap/README.md) for the three-tier index:

- [roadmap/now.md](roadmap/now.md) — 1-3 months, concrete deliverables
- [roadmap/next.md](roadmap/next.md) — 3-6 months, themes
- [roadmap/later.md](roadmap/later.md) — 6-12+ months, aspirational
- [roadmap/upstream-sync.md](roadmap/upstream-sync.md) · [roadmap/upstream-triage.md](roadmap/upstream-triage.md) — obra tracking
- [roadmap/dependency-minimization.md](roadmap/dependency-minimization.md) — install-footprint plan (all 7 PRs done; § 3.8 bumps stay open)
- [roadmap/focus-areas/](roadmap/focus-areas/) — per-theme deep dives

## Open plans and specs

- [superpowers/plans/2026-11-05-recursa-self-improving-memory.md](superpowers/plans/2026-11-05-recursa-self-improving-memory.md) — Tasks 0-11 shipped (PRs #19-#31); two owner steps open
- [superpowers/specs/2026-11-05-recursa-dependency-leverage-review.md](superpowers/specs/2026-11-05-recursa-dependency-leverage-review.md) — review gaps 1, 4 and 5 open

## Archive

[archive/](archive/) holds completed plans and specs. Each file starts with a
one-line note that gives the evidence (commit or PR). Nothing that is still
open lives there.

## Trackers

Operational work is tracked in [`/todo.md`](../todo.md); release history in
[`/CHANGELOG.md`](../CHANGELOG.md).
