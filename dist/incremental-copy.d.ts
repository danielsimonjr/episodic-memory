/**
 * The archive copy of a long transcript, built from the copy of the last run.
 *
 * A transcript is append-only and the redaction works on one line at a time. The redacted form of a line therefore
 * never changes, and a run needs to redact only the lines that came after the last run. A record beside the archive
 * copy holds the point that the last run reached. Any doubt about the record gives a full copy.
 */
/** A shorter source gets a full copy and no record: the full copy is fast, and the archive keeps fewer files. */
export declare const INCREMENTAL_MIN_BYTES: number;
/** The path of the record of an archive copy. The name does not end in `.jsonl`, so no reader takes it for a transcript. */
export declare function copyRecordPath(archivePath: string): string;
/**
 * Write the redacted copy of `src` to the temporary file `target`. `dest` is the archive copy that `target` replaces.
 *
 * The caller removes `target` on failure. After `target` replaced `dest`, the caller calls the returned function,
 * which writes the record for the next run. A record that cannot be written only makes the next copy a full one.
 *
 * @param minBytes the source size from which a copy is incremental
 */
export declare function buildArchiveCopy(src: string, dest: string, target: string, minBytes?: number): () => void;
