/**
 * The archive copy of a long transcript, built from the copy of the last run.
 *
 * A transcript is append-only and the redaction works on one line at a time. The redacted form of a line therefore
 * never changes, and a run needs to redact only the lines that came after the last run. A record beside the archive
 * copy holds the point that the last run reached. Any doubt about the record gives a full copy.
 */

import fs from 'fs';
import { createHash } from 'crypto';
import { isSecretRedactionEnabled, redactPatternsFingerprint, writeRedactedCopy } from './redact.js';

/** A shorter source gets a full copy and no record: the full copy is fast, and the archive keeps fewer files. */
export const INCREMENTAL_MIN_BYTES = 4 * 1024 * 1024;

/** The bytes at the start of the source, and before the recorded point, that must be the same as in the last run. */
const PROBE_BYTES = 64 * 1024;

interface CopyRecord {
  /** The offset in the source after its last line feed. */
  sourceEnd: number;
  /** The offset in the archive copy after its last line feed. */
  copyEnd: number;
  /** The size of the whole archive copy. */
  copySize: number;
  /** The digest of the source bytes at the start and before `sourceEnd`. */
  probe: string;
  /** The fingerprint of the redaction patterns. */
  patterns: string;
}

/** The path of the record of an archive copy. The name does not end in `.jsonl`, so no reader takes it for a transcript. */
export function copyRecordPath(archivePath: string): string {
  return `${archivePath.replace(/\.jsonl$/i, '')}-copy-state.json`;
}

function probeOf(file: string, end: number): string {
  const hash = createHash('sha256');
  const fd = fs.openSync(file, 'r');
  try {
    const length = Math.min(PROBE_BYTES, end);
    const buffer = Buffer.alloc(length);
    for (const position of [0, end - length]) {
      const read = fs.readSync(fd, buffer, 0, length, position);
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

/** The record of the last run when the source and the archive copy still agree with it, else null. */
function usableRecord(src: string, dest: string): CopyRecord | null {
  try {
    const record = JSON.parse(fs.readFileSync(copyRecordPath(dest), 'utf-8')) as CopyRecord;
    const { sourceEnd, copyEnd, copySize } = record;
    if (![sourceEnd, copyEnd, copySize].every(n => Number.isSafeInteger(n) && n > 0) || copyEnd > copySize) return null;
    if (record.patterns !== redactPatternsFingerprint()) return null;
    if (fs.statSync(dest).size !== copySize || fs.statSync(src).size < sourceEnd) return null;
    return record.probe === probeOf(src, sourceEnd) ? record : null;
  } catch {
    return null; // no record, or a file that cannot be read
  }
}

/**
 * Write the redacted copy of `src` to the temporary file `target`. `dest` is the archive copy that `target` replaces.
 *
 * The caller removes `target` on failure. After `target` replaced `dest`, the caller calls the returned function,
 * which writes the record for the next run. A record that cannot be written only makes the next copy a full one.
 *
 * @param minBytes the source size from which a copy is incremental
 */
export function buildArchiveCopy(src: string, dest: string, target: string, minBytes = INCREMENTAL_MIN_BYTES): () => void {
  if (!isSecretRedactionEnabled() || fs.statSync(src).size < minBytes) {
    writeRedactedCopy(src, target, { direct: true });
    return () => fs.rmSync(copyRecordPath(dest), { force: true });
  }
  const last = usableRecord(src, dest);
  if (last) {
    fs.copyFileSync(dest, target);
    fs.truncateSync(target, last.copyEnd);
  }
  const end = writeRedactedCopy(src, target, { direct: true, appendFrom: last?.sourceEnd });
  return () => {
    try {
      if (!end) return;
      const record: CopyRecord = {
        sourceEnd: end.sourceEnd,
        copyEnd: end.copyEnd,
        copySize: end.copySize,
        probe: probeOf(src, end.sourceEnd),
        patterns: redactPatternsFingerprint(),
      };
      fs.writeFileSync(copyRecordPath(dest), JSON.stringify(record), 'utf-8');
    } catch {
      // The next run makes a full copy.
    }
  };
}
