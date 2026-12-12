/**
 * Archive path confinement for the MCP `read` tool.
 *
 * Closes symlink / non-realpath escapes past a naive path.resolve + prefix check,
 * and provides streaming line-range reads so large JSONL files never need to land
 * fully in memory.
 */
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { getArchiveDir } from './paths.js';
/** Default cap for a full (no line-range) MCP read. Override via env. */
export const DEFAULT_MAX_READ_BYTES = 32 * 1024 * 1024;
/**
 * Return the size limit, in bytes, for a full read without a line range.
 *
 * The function reads `EPISODIC_MEMORY_MAX_READ_BYTES` on each call. The default limit is 32 MiB. A value that `parseInt` does not read as a positive number gives the default.
 */
export function maxReadBytes() {
    const raw = process.env.EPISODIC_MEMORY_MAX_READ_BYTES;
    if (raw === undefined)
        return DEFAULT_MAX_READ_BYTES;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_READ_BYTES;
}
function normalizeForCompare(p) {
    const resolved = path.resolve(p);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}
/**
 * Map a stored absolute path from an earlier archive location into the current archive.
 *
 * The index stores absolute archive paths. After the data dir moves or is copied, those paths name
 * the old location. When `resolved` is outside the archive and has a path segment equal to the
 * archive folder name, the function joins the part after the last such segment to `archiveRoot`.
 * Otherwise it returns `resolved` unchanged. The caller still runs every confinement check on the
 * result, so the mapping cannot widen what a read can reach.
 */
function rebaseIntoArchive(resolved, archiveRoot, archiveNorm) {
    const norm = normalizeForCompare(resolved);
    if (norm === archiveNorm || norm.startsWith(archiveNorm + path.sep))
        return resolved;
    const win = process.platform === 'win32';
    const base = path.basename(archiveRoot);
    const name = win ? base.toLowerCase() : base;
    const parts = resolved.split(path.sep);
    const cmp = win ? parts.map((p) => p.toLowerCase()) : parts;
    const at = cmp.lastIndexOf(name);
    if (at < 0 || at === parts.length - 1)
        return resolved;
    return path.join(archiveRoot, ...parts.slice(at + 1));
}
/**
 * Resolve a candidate path to a real path that is guaranteed to lie inside the conversation archive.
 *
 * The returned path also ends in `.jsonl`. The function rejects path traversal, symlink escapes,
 * non-jsonl files, and missing targets.
 */
export function resolveArchiveJsonlPath(candidatePath) {
    if (!candidatePath || typeof candidatePath !== 'string') {
        throw new Error('Path is required');
    }
    const archiveRoot = getArchiveDir();
    let archiveReal;
    try {
        archiveReal = fs.realpathSync(archiveRoot);
    }
    catch {
        throw new Error(`Archive directory is not accessible: ${archiveRoot}`);
    }
    // Lexical resolve first so missing files still get a clear "outside archive"
    // error when the path clearly escapes, before we hit realpath ENOENT.
    const archiveNorm = normalizeForCompare(archiveReal);
    const lexical = rebaseIntoArchive(path.resolve(candidatePath), archiveRoot, archiveNorm);
    const lexicalNorm = normalizeForCompare(lexical);
    const lexicalInside = lexicalNorm === archiveNorm ||
        lexicalNorm.startsWith(archiveNorm + path.sep);
    if (!lexicalInside) {
        throw new Error(`Path is outside the conversation archive: ${candidatePath}`);
    }
    if (!lexical.toLowerCase().endsWith('.jsonl')) {
        throw new Error(`Path must point to a .jsonl conversation file: ${candidatePath}`);
    }
    if (!fs.existsSync(lexical)) {
        throw new Error(`File not found: ${candidatePath}`);
    }
    // Refuse symlink leaves that escape the archive (realpath follows them).
    let realPath;
    try {
        realPath = fs.realpathSync(lexical);
    }
    catch (err) {
        throw new Error(`Unable to resolve path: ${candidatePath} (${err instanceof Error ? err.message : String(err)})`);
    }
    const realNorm = normalizeForCompare(realPath);
    const realInside = realNorm === archiveNorm || realNorm.startsWith(archiveNorm + path.sep);
    if (!realInside) {
        throw new Error(`Path resolves outside the conversation archive (symlink escape rejected): ${candidatePath}`);
    }
    if (!realPath.toLowerCase().endsWith('.jsonl')) {
        throw new Error(`Path must point to a .jsonl conversation file: ${candidatePath}`);
    }
    const stat = fs.lstatSync(lexical);
    if (!stat.isFile() && !stat.isSymbolicLink()) {
        throw new Error(`Path is not a file: ${candidatePath}`);
    }
    return realPath;
}
/**
 * Resolve a summary sidecar path only when the candidate JSONL path is lexically inside the archive.
 *
 * The summary file must exist and must not escape the archive through a symlink.
 * Returns null when the path is outside the archive or the summary is missing.
 */
export function safeArchiveSummaryPath(candidateJsonlPath) {
    if (!candidateJsonlPath || typeof candidateJsonlPath !== 'string') {
        return null;
    }
    let archiveReal;
    try {
        archiveReal = fs.realpathSync(getArchiveDir());
    }
    catch {
        return null;
    }
    const lexical = path.resolve(candidateJsonlPath);
    const archiveNorm = normalizeForCompare(archiveReal);
    const lexicalNorm = normalizeForCompare(lexical);
    const inside = lexicalNorm === archiveNorm ||
        lexicalNorm.startsWith(archiveNorm + path.sep);
    if (!inside)
        return null;
    if (!lexical.toLowerCase().endsWith('.jsonl'))
        return null;
    const summaryLexical = lexical.replace(/\.jsonl$/i, '-summary.txt');
    const summaryNorm = normalizeForCompare(summaryLexical);
    const summaryInside = summaryNorm === archiveNorm ||
        summaryNorm.startsWith(archiveNorm + path.sep);
    if (!summaryInside)
        return null;
    if (!fs.existsSync(summaryLexical))
        return null;
    try {
        const realSummary = fs.realpathSync(summaryLexical);
        const realNorm = normalizeForCompare(realSummary);
        if (!(realNorm === archiveNorm || realNorm.startsWith(archiveNorm + path.sep))) {
            return null;
        }
        return realSummary;
    }
    catch {
        return null;
    }
}
/**
 * Stream a JSONL file, optionally restricted to a 1-indexed inclusive line range.
 * Enforces a byte-size cap when reading without an end bound on huge files.
 */
export async function readJsonlLines(filePath, startLine, endLine) {
    const stat = fs.statSync(filePath);
    const hasRange = startLine !== undefined || endLine !== undefined;
    const cap = maxReadBytes();
    if (!hasRange && stat.size > cap) {
        throw new Error(`File is ${stat.size} bytes, which exceeds the ${cap}-byte MCP read cap. ` +
            `Pass startLine/endLine to read a slice, or raise EPISODIC_MEMORY_MAX_READ_BYTES.`);
    }
    const from = startLine !== undefined ? Math.max(1, startLine) : 1;
    const to = endLine !== undefined ? endLine : Number.POSITIVE_INFINITY;
    if (to < from) {
        throw new Error(`endLine (${endLine}) must be >= startLine (${startLine ?? 1})`);
    }
    const stream = fs.createReadStream(filePath, { encoding: 'utf-8' });
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
    const selected = [];
    let lineNo = 0;
    let bytesAccumulated = 0;
    try {
        for await (const line of rl) {
            lineNo++;
            if (lineNo < from)
                continue;
            if (lineNo > to)
                break;
            // Cap even ranged reads so a huge endLine can't OOM the process.
            bytesAccumulated += Buffer.byteLength(line, 'utf-8') + 1;
            if (bytesAccumulated > cap) {
                throw new Error(`Selected line range exceeds the ${cap}-byte MCP read cap. ` +
                    `Narrow startLine/endLine or raise EPISODIC_MEMORY_MAX_READ_BYTES.`);
            }
            selected.push(line);
        }
    }
    finally {
        rl.close();
        stream.destroy();
    }
    return selected.join('\n');
}
