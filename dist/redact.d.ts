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
/**
 * Return true when secret redaction is enabled.
 *
 * Read the `EPISODIC_MEMORY_REDACT_SECRETS` variable on each call. Redaction is on unless the variable is
 * `0`, `false`, `no` or `off`. Case and surrounding spaces do not matter.
 */
export declare function isSecretRedactionEnabled(): boolean;
/** The variable that names a pattern file. The file replaces the shipped list. A blank value counts as absent. */
export declare const REDACT_PATTERNS_FILE_ENV = "EPISODIC_MEMORY_REDACT_PATTERNS_FILE";
/** The error of a pattern file that cannot be read, or whose entry fails the check. The message names the file or the entry. */
export declare class RedactConfigError extends Error {
    constructor(message: string);
}
/** One checked pattern. The regex is global, so one replace call covers every hit. */
export interface RedactPattern {
    name: string;
    re: RegExp;
}
/** Forget the loaded patterns. The next redaction reads the file again. */
export declare function resetRedactPatternsCache(): void;
/**
 * The checked patterns, in file order. The process reads each file one time.
 *
 * @throws RedactConfigError when the file cannot be read or parsed, or an entry fails the check.
 */
export declare function loadRedactPatterns(): RedactPattern[];
/**
 * Replace each secret-shaped substring with `[REDACTED:<name>]`, where the name is the pattern name.
 * Idempotent for already-redacted text. Pattern order decides overlaps: the first pattern wins.
 *
 * @throws RedactConfigError when the pattern file fails to load.
 */
export declare function redactSecrets(text: string): string;
/** Redact unless the setting switches redaction off; then return the text unchanged. */
export declare function maybeRedactSecrets(text: string): string;
/** Redact every string value of a parsed JSON value. Keys and non-string values stay as they are. */
export declare function redactJsonValue(value: unknown): unknown;
/**
 * Redact the secrets in the text of a JSONL transcript.
 *
 * A line that parses as JSON is redacted value by value, because a word boundary does not match after a JSON
 * escape such as a backslash-n. A line that holds no secret stays byte for byte as it was. A line that does not
 * parse is redacted as plain text. The line count and the line ends (LF or CRLF) stay the same.
 */
export declare function redactJsonl(text: string): string;
/** Forget that the off-switch warning was written. A test calls this. */
export declare function resetRedactOffWarning(): void;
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
 * @throws RedactConfigError when the pattern file fails to load.
 */
export declare function writeRedactedCopy(src: string, target: string, options?: {
    direct?: boolean;
}): void;
/** Write summary text to `target`, with secrets redacted unless the setting switches redaction off. */
export declare function writeSummaryText(target: string, text: string): void;
/**
 * Write a JSON failure record to `target`. The `lastError` text is redacted unless the setting switches redaction off.
 * The error text can echo model output, which can echo a secret.
 */
export declare function writeSummaryFailure(target: string, record: {
    lastError: string;
    [key: string]: unknown;
}): void;
