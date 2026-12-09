# Focus area: Security hardening

> Threat model for episodic-memory, what's already mitigated on the fork,
> and the systematic sweep that should follow.

## The data this plugin touches

Episodic-memory indexes **every Claude Code and Codex conversation** on
The user's machine. Conversations regularly contain:

- API keys, tokens, OAuth secrets pasted for debugging
- Internal company details, customer names, financial data
- Source-code paths revealing project structure
- Personal info — names, emails, projects, schedules
- File-system paths revealing the user's directory layout

The DB at `~/.config/superpowers/conversation-index/db.sqlite` and the
archive at `~/.config/superpowers/conversation-archive/` are
**plaintext** today. **Anyone with read access to those paths can
reconstruct the user's entire AI-coding history.**

This isn't unique to episodic-memory — the underlying Claude Code
session JSONL is also plaintext at `~/.claude/projects/`. But
episodic-memory aggregates and indexes for search, which makes the
data more useful — both to the user AND a potential attacker.

## Threat model

| Threat | Severity | Mitigation today | Status |
|---|---|---|---|
| **Prompt injection → MCP `read` reads arbitrary files** | HIGH | Fork hardened: `read` confined to archive dir + `.jsonl` + realpath (symlink-safe) + size/stream caps | ✅ Closed (`6cadc20` + P0/P1 follow-up) |
| **Malicious conversation JSONL → RCE during parse/index** | MEDIUM | Parser uses `JSON.parse` (safe); no eval; no shell construction | ✅ Not exploitable as audited 2026-05-18 |
| **Malicious conversation JSONL → embeddings inject** | LOW | Embedder is text-only; no model-side code injection vector | ✅ Not exploitable |
| **DB at rest readable by other local users** | MEDIUM | Dirs `0700`, DB `0600` (best-effort); document FileVault/BitLocker | ✅ Plugin-enforced modes + docs |
| **DB exfiltration via backup** | MEDIUM | None — backups (Dropbox, Time Machine) inherit plaintext | ⚠️ Documented; user awareness |
| **Hook script env-var hijack (`PLUGIN_ROOT`)** | LOW | Falls back to `CLAUDE_PLUGIN_ROOT`; both injected by Claude Code | ⚠️ Trust boundary is Claude Code |
| **Secrets accidentally indexed → embedded into model** | MEDIUM | Redaction **on by default** on archive copy; `EPISODIC_MEMORY_REDACT_SECRETS=0` opts out (`src/redact.ts`, [1.16.0]) | ✅ Shipped |
| **Unsafe custom summarizer API base URL** | HIGH | `https:` (or localhost `http:`) validation; reject embedded creds | ✅ Closed |
| **Hook script silently fails, leaving index stale** | LOW | `sync-errors.log` + `doctor` surfaces recent errors | ✅ Shipped (`cli/sync-hook.js`, `src/doctor.ts`) |
| **MCP tool can be called by ANY agent that connects** | MEDIUM | MCP framework has no per-tool authz | ⚠️ Architectural; needs upstream MCP support |

## Mitigations we've shipped (fork)

### `read` tool path traversal closed
**Commit:** `6cadc20`

Was: tool accepted any `params.path` string with only `existsSync`.
Now: resolved path must lie inside `getArchiveDir()` AND end in `.jsonl`.
Verified: all legitimate `archive_path` values come from
`path.join(projectArchive, file)` rooted in the archive dir, so this is
non-breaking.

### SQL injection: not exploitable (audit confirmation)
**No code change; verification only**

All `db.prepare()` calls use `?` placeholders; template-string SQL only
interpolates a hardcoded column-list constant (`EXCHANGE_SELECT_COLUMNS`
in `search.ts:56`). Verified across all 5 files using DB exec/prepare
during the May 2026 audit.

### Hardcoded secrets: none present (audit confirmation)
**No code change; verification only**

Grep for token-shape regexes (`sk-`, `npm_`, `gh[pousr]_`, `AKIA`,
`AIza`, JWT, Slack tokens) returned zero hits in `src/`, `cli/`,
`scripts/`, `test/`.

## What's still open

### 1. Secret-aware indexing — 📦 shipped (default on)
**Severity: MEDIUM** · **Shipped:** [1.16.0] archive copies redact secret-shaped values before index/embed; `src/redact.ts`, `src/sync.ts`. Opt-out: `EPISODIC_MEMORY_REDACT_SECRETS=0`.

**Remaining:** extend redaction to MCP search-return paths where not already applied; cloud-embedder scenario stays documented in [later.md](../later.md) Theme E.

### 2. DB encryption at rest
**Severity: MEDIUM** · **Effort: high**

The plugin opens a plain SQLite file. Options for encryption at rest:

- Add a SQLCipher build, for example `@journeyapps/better-sqlite3-multiple-ciphers`. Cost: a native dependency, a rebuild on every platform, a dep maturity question, and a second database driver behind `src/sqlite.ts`.
- Encrypt at the filesystem layer (BitLocker, FileVault, dm-crypt) and
  document instead of bundling. Cost: pushes the work to the user.
- Per-row encryption of just the sensitive columns (user/assistant
  messages). Cost: complexity, can't search encrypted columns.

Recommendation: document filesystem-layer encryption as the primary
mitigation; offer SQLCipher as an opt-in for high-security users.

### 3. MCP tool authorization
**Severity: MEDIUM** · **Effort: depends on upstream MCP spec**

The MCP protocol today has no per-tool authorization. Any client that
connects to the server can call `search` and `read`. This is fine in
The user's single-user setup but a real concern for:

- Multi-tenant deployments (not the user's case)
- Shared machines (still a concern)
- Compromised agents that get redirected to call dangerous tools

**Proposal:** monitor MCP spec evolution. If the protocol adds
capability negotiation or scopes, adopt them. Until then, this is
architectural — outside the fork's scope to fix alone.

### 4. Audit of write paths — 📦 documented
**Severity: LOW-MEDIUM** · **Shipped:** `docs/security.md` consolidates assets, trust boundaries, and write-path notes.

The fork hardened `read`. The `write` surface in the plugin is:

- DB writes (insert/update via parameterized SQL) — safe
- Archive file writes (`fs.copyFileSync(sourcePath, archivePath)`) — `sourcePath` is from filesystem scan, not user input; safe
- Summary file writes — same provenance; safe
- `*.embedding-migration.lock` file — own PID only

But: the `summarizer.ts` makes outbound HTTP requests to the Claude
API. Audit:

- TLS verification on?
- API key from env var only (not file)?
- No HTTP fallback?

### 5. Hook integrity
**Severity: LOW** · **Effort: small**

`hooks/hooks.json` runs a node script on every SessionStart. If an
attacker can write to that file, they have arbitrary code execution.
But: `~/.claude/plugins/cache/` is user-writable, so an attacker who
can write there can do anything. The hook itself isn't the weakest link.

**Proposal:** document that the user trusts their plugin install dir,
no code change needed.

## A written threat model document — 📦 shipped

**Evidence:** `docs/security.md` (Theme 7 deliverable, referenced from `todo.md` medium-term Theme 7).

**Remaining:** keep the doc current when MCP surface or storage layout changes; SQLCipher opt-in if built.

## Audit tooling

The May 2026 audit was largely manual + targeted grep. For future
audits:

- **`gitleaks scan`** — pre-built tool for hardcoded-secret detection
- **`npm audit`** — already in use; clean as of 2026-05-18
- **`snyk test`** — third-party for transitive dep CVEs; could
  supplement npm audit
- **Manual RLM pass** — for codebase-wide pattern checks (the
  May 2026 audit pattern). Re-run before any major dep bump or schema
  change.

## See also

- [`../now.md`](../now.md) — current security-relevant work
- [`../next.md`](../next.md) § Theme 7 — Security hardening (continued)
- [`/CLAUDE.md`](../../../CLAUDE.md) § Critical gotchas — operational details
