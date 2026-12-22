import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { buildArchiveCopy, copyRecordPath } from '../src/incremental-copy.js';
import { redactJsonl, resetRedactPatternsCache, REDACT_PATTERNS_FILE_ENV } from '../src/redact.js';
import { safeRmSync } from './test-utils.js';

// Built at run time, so no token-shaped literal sits in the repo.
const secret = ['gh', 'p_'].join('') + 'A'.repeat(36);
const line = (text: string) => JSON.stringify({ text });

describe('buildArchiveCopy', () => {
  let dir: string;
  let src: string;
  let dest: string;
  const prev = process.env[REDACT_PATTERNS_FILE_ENV];

  /** One sync of the file: build the temporary copy, replace the archive copy, write the record. */
  const copy = (minBytes = 1): string => {
    const target = join(dir, 'tmp');
    const record = buildArchiveCopy(src, dest, target, minBytes);
    fs.renameSync(target, dest);
    record();
    return fs.readFileSync(dest, 'utf-8');
  };
  /** Change one byte pair of the archive copy, size unchanged. A full copy removes the change; a kept prefix shows it. */
  const markPrefix = () => {
    const text = fs.readFileSync(dest, 'utf-8');
    fs.writeFileSync(dest, text.replace('first', 'FIRST'));
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(join(tmpdir(), 'em-inc-copy-'));
    src = join(dir, 'source.jsonl');
    dest = join(dir, 'archive.jsonl');
    delete process.env[REDACT_PATTERNS_FILE_ENV];
    resetRedactPatternsCache();
    fs.writeFileSync(src, `${line('first')}\n${line(`é ${secret}`)}\n`);
  });
  afterEach(() => {
    if (prev === undefined) delete process.env[REDACT_PATTERNS_FILE_ENV];
    else process.env[REDACT_PATTERNS_FILE_ENV] = prev;
    resetRedactPatternsCache();
    safeRmSync(dir);
  });

  it('keeps the redacted prefix and redacts the appended lines', () => {
    expect(copy()).toBe(redactJsonl(fs.readFileSync(src, 'utf-8')));
    markPrefix();
    fs.appendFileSync(src, `${line(`late ${secret}`)}\n`);
    const text = copy();
    expect(text).toContain('FIRST');
    expect(text).not.toContain(secret);
    expect(text.replace('FIRST', 'first')).toBe(redactJsonl(fs.readFileSync(src, 'utf-8')));
  });

  it('gives the bytes of a full copy at every cut of the source', () => {
    const whole = Buffer.from(`${line('first')}\r\n${line(`é ${secret}`)}\n\n${line('tail')}\nnot json ${secret}\n${line('end')}`);
    for (let cut = 1; cut < whole.length; cut += 3) {
      fs.rmSync(dest, { force: true });
      fs.rmSync(copyRecordPath(dest), { force: true });
      fs.writeFileSync(src, whole.subarray(0, cut));
      copy();
      fs.writeFileSync(src, whole);
      expect(copy(), `cut ${cut}`).toBe(redactJsonl(whole.toString('utf-8')));
    }
  });

  it.each([
    ['the source start changed', () => fs.writeFileSync(src, `${line('other')}\n${line('second')}\n${line('x'.repeat(200))}\n`)],
    ['the source is shorter', () => fs.writeFileSync(src, `${line('first')}\n`)],
    ['the archive copy has another size', () => fs.appendFileSync(dest, 'x')],
    ['the record is not JSON', () => fs.writeFileSync(copyRecordPath(dest), '{')],
    ['the patterns changed', () => {
      const file = join(dir, 'patterns.json');
      fs.writeFileSync(file, JSON.stringify([{ name: 'word', regex: 'second' }]));
      process.env[REDACT_PATTERNS_FILE_ENV] = file;
    }],
  ])('makes a full copy when %s', (_name, change) => {
    copy();
    markPrefix();
    change();
    expect(copy()).toBe(redactJsonl(fs.readFileSync(src, 'utf-8')));
  });

  it('keeps no record for a short source', () => {
    copy();
    expect(fs.existsSync(copyRecordPath(dest))).toBe(true);
    copy(1024 * 1024);
    expect(fs.existsSync(copyRecordPath(dest))).toBe(false);
  });
});
