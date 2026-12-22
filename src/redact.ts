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
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';
import { StringDecoder } from 'string_decoder';
import { renameWithRetry } from './fs-retry.js';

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

/** The pattern file that ships in the package root. One lookup: a transcript copy asks for it once per string. */
const SHIPPED_PATTERNS_PATH = fileURLToPath(new URL('../redact-patterns.json', import.meta.url));

/** The path of the pattern file: the variable, else the shipped file. */
function patternsPath(): string {
  return process.env[REDACT_PATTERNS_FILE_ENV]?.trim() || SHIPPED_PATTERNS_PATH;
}

/** Check the parsed content of a pattern file and compile each regex. Throws RedactConfigError. */
function compilePatterns(file: string, content: unknown): RedactPattern[] {
  let data: unknown = content;
  let allowEmpty = false;
  if (content && typeof content === 'object' && !Array.isArray(content)) {
    const obj = content as { patterns?: unknown; allowEmpty?: unknown };
    if (obj.allowEmpty !== undefined && typeof obj.allowEmpty !== 'boolean') {
      throw new RedactConfigError(`Redaction pattern file ${file}: allowEmpty must be true or false`);
    }
    allowEmpty = obj.allowEmpty === true;
    data = obj.patterns;
  }
  if (!Array.isArray(data)) throw new RedactConfigError(`Redaction pattern file ${file}: the content must be a list of {name, regex} entries, or an object with a patterns list`);
  if (data.length === 0 && !allowEmpty) {
    throw new RedactConfigError(`Redaction pattern file ${file}: the pattern list is empty, so nothing would be redacted. Add a pattern, or set "allowEmpty": true in the object form {"allowEmpty": true, "patterns": []}`);
  }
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

/** A digest of the loaded patterns. Two equal digests give the same redacted text for the same line. */
export function redactPatternsFingerprint(): string {
  const list = loadRedactPatterns().map(({ name, re }) => [name, re.source, re.flags]);
  return createHash('sha256').update(JSON.stringify(list)).digest('hex');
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
export function redactJsonValue(value: unknown): unknown {
  if (typeof value === 'string') return redactSecrets(value);
  if (Array.isArray(value)) return value.map(redactJsonValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      // defineProperty keeps a "__proto__" key as data; a plain assignment would set the prototype.
      Object.defineProperty(out, k, { value: redactJsonValue(v), enumerable: true, writable: true, configurable: true });
    }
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
  return text.split('\n').map(redactJsonlLine).join('\n');
}

/** Redact one transcript line. A trailing CR stays. A line that is not JSON is redacted as plain text. */
function redactJsonlLine(raw: string): string {
  const cr = raw.endsWith('\r') ? '\r' : '';
  const line = cr ? raw.slice(0, -1) : raw;
  if (!line) return raw;
  try {
    const parsed = JSON.parse(line);
    const rewritten = JSON.stringify(redactJsonValue(parsed));
    // A secret-free line keeps its bytes, so a transcript without secrets copies unchanged.
    return (rewritten === JSON.stringify(parsed) ? line : rewritten) + cr;
  } catch {
    return redactSecrets(line) + cr;
  }
}

/** True after the process wrote the warning that redaction is off. */
let offWarned = false;

/** Forget that the off-switch warning was written. A test calls this. */
export function resetRedactOffWarning(): void {
  offWarned = false;
}

/** The end of the complete lines after a copy: the text that a later copy can keep. */
export interface CopyEnd {
  /** The offset in the source after its last line feed. */
  sourceEnd: number;
  /** The offset in the copy after its last line feed. */
  copyEnd: number;
  /** The size of the copy. */
  copySize: number;
}

/** Bytes read at one time by the streamed copy. */
const COPY_CHUNK_BYTES = 1024 * 1024;

/**
 * Write the archive copy of a transcript to `target`. The copy has its secrets redacted unless the setting
 * EPISODIC_MEMORY_REDACT_SECRETS switches redaction off. The source file never changes.
 * Every archive write goes through this function.
 *
 * The function reads the source in chunks and redacts it one line at a time, so memory use follows the longest
 * line and not the file size. It writes a temporary file beside `target` and renames it over `target`. A failed
 * run (a bad pattern file, for example) leaves no copy and no temporary file.
 *
 * @param options.direct Write `target` itself, with no temporary file and no rename. Use it only when `target` is already a temporary file that the caller removes on failure.
 * @param options.appendFrom Redact the source from this offset only and append to `target`. The offset must follow a line feed, and `target` must hold the redacted text of the lines before it. Use it only with `direct`.
 * @returns the end of the complete lines, or null when the source has no line feed or the setting switches redaction off.
 * @throws RedactConfigError when the pattern file fails to load.
 */
export function writeRedactedCopy(
  src: string,
  target: string,
  options: { direct?: boolean; appendFrom?: number } = {}
): CopyEnd | null {
  if (!isSecretRedactionEnabled()) {
    if (!offWarned) {
      offWarned = true;
      console.error('EPISODIC_MEMORY_REDACT_SECRETS switches redaction off: archive copies are written as they are.');
    }
    fs.copyFileSync(src, target);
    return null;
  }
  loadRedactPatterns(); // fail before any file is created
  const tmp = options.direct ? target : `${target}.redact-tmp.${process.pid}`;
  const input = fs.openSync(src, 'r');
  let output = -1;
  try {
    const start = options.appendFrom ?? 0;
    output = fs.openSync(tmp, start > 0 ? 'a' : 'w');
    const decoder = new StringDecoder('utf8');
    const buffer = Buffer.allocUnsafe(COPY_CHUNK_BYTES);
    let pending = '';
    let first = true;
    // appendFileSync on a descriptor writes in full; the batch keeps the number of writes low.
    let batch: string[] = [];
    let batchChars = 0;
    const flush = (): void => {
      if (batch.length > 0) fs.appendFileSync(output, batch.join(''), 'utf-8');
      batch = [];
      batchChars = 0;
    };
    const emit = (line: string): void => {
      const text = (first ? '' : '\n') + redactJsonlLine(line);
      first = false;
      batch.push(text);
      batchChars += text.length;
      if (batchChars >= COPY_CHUNK_BYTES) flush();
    };
    let position = start;
    let sourceEnd = start;
    for (;;) {
      const n = fs.readSync(input, buffer, 0, buffer.length, position);
      if (n === 0) break;
      const lastFeed = buffer.lastIndexOf(10, n - 1);
      if (lastFeed !== -1) sourceEnd = position + lastFeed + 1;
      position += n;
      pending += decoder.write(buffer.subarray(0, n));
      let nl = pending.indexOf('\n');
      while (nl !== -1) {
        emit(pending.slice(0, nl));
        pending = pending.slice(nl + 1);
        nl = pending.indexOf('\n');
      }
    }
    pending += decoder.end();
    emit(pending);
    flush();
    const copySize = fs.fstatSync(output).size;
    // The text after the last line feed can still grow, so a later copy must redact it again.
    const copyEnd = copySize - Buffer.byteLength(redactJsonlLine(pending), 'utf-8');
    fs.closeSync(output);
    output = -1;
    if (!options.direct) renameWithRetry(tmp, target);
    return sourceEnd > 0 ? { sourceEnd, copyEnd, copySize } : null;
  } catch (error) {
    if (output !== -1) fs.closeSync(output);
    if (!options.direct) {
      try { fs.unlinkSync(tmp); } catch { /* the temporary file may not exist */ }
    }
    throw error;
  } finally {
    fs.closeSync(input);
  }
}

/** Write summary text to `target`, with secrets redacted unless the setting switches redaction off. */
export function writeSummaryText(target: string, text: string): void {
  fs.writeFileSync(target, maybeRedactSecrets(text), 'utf-8');
}

/**
 * Write a JSON failure record to `target`. The `lastError` text is redacted unless the setting switches redaction off.
 * The error text can echo model output, which can echo a secret.
 */
export function writeSummaryFailure(target: string, record: { lastError: string; [key: string]: unknown }): void {
  fs.writeFileSync(target, JSON.stringify({ ...record, lastError: maybeRedactSecrets(record.lastError) }), 'utf-8');
}
