/**
 * Secret redaction for ingested and returned conversation text.
 *
 * Redaction is ON by default. Set EPISODIC_MEMORY_REDACT_SECRETS to 0, false, no or off to switch it off.
 * Patterns come from `redact-patterns.json` (override: `EPISODIC_MEMORY_REDACT_PATTERNS_FILE`). Each hit becomes `[REDACTED:<name>]`.
 * Pattern redaction is best-effort: a secret with no known shape stays.
 * Redaction is lossy for search recall on the redacted tokens themselves.
 *
 * Applied:
 * - when sync, index or rebuild writes the archive copy of a transcript (see writeRedactedCopy)
 * - when a summary file is written (see writeSummaryText)
 * - at insert time (before embedding + DB write)
 * - at search-return time (covers rows indexed before redaction was on)
 */

import fs from 'fs';
import { fileURLToPath } from 'url';

const FALSY = new Set(['0', 'false', 'no', 'off']);

/**
 * Return true when secret redaction is enabled.
 *
 * Read the `EPISODIC_MEMORY_REDACT_SECRETS` variable on each call. Redaction is on unless the variable is
 * `0`, `false`, `no` or `off`. Case and surrounding spaces do not matter.
 */
export function isSecretRedactionEnabled(): boolean {
  const raw = process.env.EPISODIC_MEMORY_REDACT_SECRETS;
  if (!raw) return true;
  return !FALSY.has(raw.trim().toLowerCase());
}

/** The variable that names a pattern file. The file replaces the shipped list. A blank value counts as absent. */
export const REDACT_PATTERNS_FILE_ENV = 'EPISODIC_MEMORY_REDACT_PATTERNS_FILE';

/** The error of a pattern file that cannot be read, or whose entry fails the check. The message names the file or the entry. */
export class RedactConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RedactConfigError';
  }
}

/** One checked pattern. The regex is global, so one replace call covers every hit. */
export interface RedactPattern {
  name: string;
  re: RegExp;
}

const NAME_RE = /^[A-Za-z0-9_-]+$/;
const FLAGS_RE = /^[imsu]*$/;

/** The pattern file that ships in the package root. */
function shippedPatternsPath(): string {
  return fileURLToPath(new URL('../redact-patterns.json', import.meta.url));
}

/** The path of the pattern file: the variable, else the shipped file. */
function patternsPath(): string {
  return process.env[REDACT_PATTERNS_FILE_ENV]?.trim() || shippedPatternsPath();
}

/** Check the parsed content of a pattern file and compile each regex. Throws RedactConfigError. */
function compilePatterns(file: string, data: unknown): RedactPattern[] {
  if (!Array.isArray(data)) throw new RedactConfigError(`Redaction pattern file ${file}: the content must be a list of {name, regex} entries`);
  const seen = new Set<string>();
  return data.map((entry, i) => {
    const e = (entry ?? {}) as { name?: unknown; regex?: unknown; flags?: unknown };
    const label = typeof e.name === 'string' && e.name ? `entry "${e.name}"` : `entry #${i}`;
    if (typeof e.name !== 'string' || !NAME_RE.test(e.name)) {
      throw new RedactConfigError(`Redaction pattern file ${file}: ${label} needs a name of letters, digits, "_" and "-"`);
    }
    if (typeof e.regex !== 'string' || !e.regex) {
      throw new RedactConfigError(`Redaction pattern file ${file}: ${label} needs a regex string`);
    }
    if (e.flags !== undefined && (typeof e.flags !== 'string' || !FLAGS_RE.test(e.flags))) {
      throw new RedactConfigError(`Redaction pattern file ${file}: ${label} has flags other than i, m, s and u`);
    }
    if (seen.has(e.name)) throw new RedactConfigError(`Redaction pattern file ${file}: ${label} is listed twice`);
    seen.add(e.name);
    let re: RegExp;
    try {
      re = new RegExp(e.regex, `g${(e.flags as string | undefined) ?? ''}`);
    } catch (err) {
      throw new RedactConfigError(`Redaction pattern file ${file}: ${label} has an invalid regex: ${(err as Error).message}`);
    }
    if (new RegExp(re.source, re.flags).test('')) {
      throw new RedactConfigError(`Redaction pattern file ${file}: ${label} matches the empty text`);
    }
    return { name: e.name, re };
  });
}

let cache: { path: string; patterns: RedactPattern[] } | null = null;

/** Forget the loaded patterns. The next redaction reads the file again. */
export function resetRedactPatternsCache(): void {
  cache = null;
}

/**
 * The checked patterns, in file order. The process reads each file one time.
 *
 * @throws RedactConfigError when the file cannot be read or parsed, or an entry fails the check.
 */
export function loadRedactPatterns(): RedactPattern[] {
  const file = patternsPath();
  if (cache?.path === file) return cache.patterns;
  let data: unknown;
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (err) {
    throw new RedactConfigError(`Redaction pattern file ${file} cannot be read: ${(err as Error).message}`);
  }
  const patterns = compilePatterns(file, data);
  cache = { path: file, patterns };
  return patterns;
}

/**
 * Replace each secret-shaped substring with `[REDACTED:<name>]`, where the name is the pattern name.
 * Idempotent for already-redacted text. Pattern order decides overlaps: the first pattern wins.
 *
 * @throws RedactConfigError when the pattern file fails to load.
 */
export function redactSecrets(text: string): string {
  if (!text) return text;
  let out = text;
  for (const { name, re } of loadRedactPatterns()) {
    re.lastIndex = 0;
    out = out.replace(re, `[REDACTED:${name}]`);
  }
  return out;
}

/** Redact unless the setting switches redaction off; then return the text unchanged. */
export function maybeRedactSecrets(text: string): string {
  if (!isSecretRedactionEnabled()) return text;
  return redactSecrets(text);
}

/** Redact every string value of a parsed JSON value. Keys and non-string values stay as they are. */
function redactValue(value: unknown): unknown {
  if (typeof value === 'string') return redactSecrets(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactValue(v);
    return out;
  }
  return value;
}

/**
 * Redact the secrets in the text of a JSONL transcript.
 *
 * A line that parses as JSON is redacted value by value, because a word boundary does not match after a JSON
 * escape such as a backslash-n. A line that holds no secret stays byte for byte as it was. A line that does not
 * parse is redacted as plain text. The line count and the line ends (LF or CRLF) stay the same.
 */
export function redactJsonl(text: string): string {
  return text
    .split('\n')
    .map((raw) => {
      const cr = raw.endsWith('\r') ? '\r' : '';
      const line = cr ? raw.slice(0, -1) : raw;
      if (!line) return raw;
      try {
        const parsed = JSON.parse(line);
        const rewritten = JSON.stringify(redactValue(parsed));
        // A secret-free line keeps its bytes, so a transcript without secrets copies unchanged.
        return (rewritten === JSON.stringify(parsed) ? line : rewritten) + cr;
      } catch {
        return redactSecrets(line) + cr;
      }
    })
    .join('\n');
}

/**
 * Write the archive copy of a transcript to `target`. The copy has its secrets redacted unless the setting
 * EPISODIC_MEMORY_REDACT_SECRETS switches redaction off. The source file never changes.
 * Every archive write goes through this function.
 */
export function writeRedactedCopy(src: string, target: string): void {
  if (!isSecretRedactionEnabled()) {
    fs.copyFileSync(src, target);
    return;
  }
  fs.writeFileSync(target, redactJsonl(fs.readFileSync(src, 'utf-8')), 'utf-8');
}

/** Write summary text to `target`, with secrets redacted unless the setting switches redaction off. */
export function writeSummaryText(target: string, text: string): void {
  fs.writeFileSync(target, maybeRedactSecrets(text), 'utf-8');
}
