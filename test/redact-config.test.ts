import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  redactSecrets,
  redactJsonl,
  loadRedactPatterns,
  resetRedactPatternsCache,
  RedactConfigError,
  REDACT_PATTERNS_FILE_ENV,
  writeRedactedCopy,
  writeSummaryText,
} from '../src/redact.js';
import { safeRmSync } from './test-utils.js';

// Every fake token is built at run time from parts, so no token-shaped literal sits in the repo.
const rep = (s: string, n: number) => s.repeat(n);
const fakes: Record<string, string> = {
  'github-token': ['gh', 'p_'].join('') + rep('A', 36),
  'github-token-oauth': ['gh', 'o_'].join('') + rep('B', 36),
  'github-token-user': ['gh', 'u_'].join('') + rep('C', 36),
  'github-token-server': ['gh', 's_'].join('') + rep('D', 36),
  'github-token-refresh': ['gh', 'r_'].join('') + rep('E', 36),
  'github-pat': ['github', '_pat_'].join('') + rep('F9', 30),
  'openai-key': ['s', 'k-'].join('') + rep('Ab7', 16),
  'openai-key-proj': ['s', 'k-proj-'].join('') + rep('Cd8_', 14),
  'anthropic-key': ['s', 'k-ant-api03-'].join('') + rep('Ef9-', 14),
  'google-api-key': ['AI', 'za'].join('') + rep('Gh1_', 9),
  'aws-access-key-id': ['AK', 'IA'].join('') + rep('Q7', 8),
  'aws-access-key-id-temp': ['AS', 'IA'].join('') + rep('R8', 8),
  'slack-token': ['xo', 'xb-'].join('') + '123456789012-' + rep('hJ2', 6),
  'npm-token': ['npm', '_'].join('') + rep('Kk3', 12),
};
const markerOf = (family: string) => `[REDACTED:${family.replace(/-(oauth|user|server|refresh|proj|temp)$/, '')}]`;

describe('default patterns', () => {
  const prev = process.env[REDACT_PATTERNS_FILE_ENV];
  beforeEach(() => {
    delete process.env[REDACT_PATTERNS_FILE_ENV];
    resetRedactPatternsCache();
  });
  afterEach(() => {
    if (prev === undefined) delete process.env[REDACT_PATTERNS_FILE_ENV];
    else process.env[REDACT_PATTERNS_FILE_ENV] = prev;
    resetRedactPatternsCache();
  });

  for (const [family, token] of Object.entries(fakes)) {
    it(`redacts ${family} and the marker names it`, () => {
      const out = redactSecrets(`before ${token} after`);
      expect(out).toBe(`before ${markerOf(family)} after`);
      expect(out).not.toContain(token);
    });
  }

  it('redacts an Authorization Bearer header and names it', () => {
    const tok = rep('abcDEF123', 4);
    expect(redactSecrets(`Authorization: Bearer ${tok}`)).toBe('Authorization: [REDACTED:bearer-token]');
  });

  it('removes a multi-line private key block whole', () => {
    const body = rep('MIIEvQIBADANBgkqhkiG9w0BAQEFAASC', 6);
    const block = ['-----BEGIN ', 'PRIVATE KEY-----'].join('') + `\n${body}\n${body}\n` + ['-----END ', 'PRIVATE KEY-----'].join('');
    const out = redactSecrets(`key:\n${block}\nafter`);
    expect(out).toBe('key:\n[REDACTED:private-key]\nafter');
    const rsa = block.replace(/BEGIN /, 'BEGIN RSA ').replace(/END /, 'END RSA ');
    expect(redactSecrets(rsa)).toBe('[REDACTED:private-key]');
  });

  it('leaves ordinary text, a git SHA, a UUID and a base64 chunk unchanged', () => {
    const sha = '0123456789abcdef0123456789abcdef01234567';
    const uuid = '123e4567-e89b-42d3-a456-426614174000';
    const b64 = Buffer.from(Array.from({ length: 600 }, (_, i) => (i * 37 + 11) % 256)).toString('base64');
    const text = `Fix the skill build in commit ${sha} for session ${uuid}.\nThe sk-learn package and a task-list are fine. data:image/png;base64,${b64}`;
    expect(redactSecrets(text)).toBe(text);
  });

  it('does not take the next line after a bare Bearer', () => {
    expect(redactSecrets('Header is Bearer\n\nPlain words.')).toBe('Header is Bearer\n\nPlain words.');
  });

  it('keeps JSONL valid when a token sits inside a JSON string with escapes', () => {
    const tok = fakes['github-token'];
    const line = JSON.stringify({ type: 'user', message: { content: `say "hi"\n\tpath C:\\x ${tok}\\end` } });
    const out = redactJsonl(line + '\n' + line + '\n');
    const lines = out.split('\n');
    expect(lines.length).toBe(3);
    const parsed = JSON.parse(lines[0]);
    expect(parsed.message.content).toBe('say "hi"\n\tpath C:\\x [REDACTED:github-token]\\end');
    expect(out).not.toContain(tok);
  });

  it('redacts a 5 MB transcript fast', () => {
    const tok = fakes['openai-key'];
    const row = JSON.stringify({ type: 'user', message: { content: `some ordinary words about code ${tok} and more words`.repeat(4) } });
    const text = (row + '\n').repeat(Math.ceil((5 * 1024 * 1024) / (row.length + 1)));
    const t0 = performance.now();
    const out = redactJsonl(text);
    const ms = performance.now() - t0;
    expect(out).not.toContain(tok);
    expect(ms).toBeLessThan(15000);
    console.warn(`redactJsonl 5MB: ${ms.toFixed(0)} ms`);
  });
});

describe('pattern config', () => {
  let dir: string;
  const prev = process.env[REDACT_PATTERNS_FILE_ENV];
  beforeEach(() => {
    dir = fs.mkdtempSync(join(tmpdir(), 'em-redact-cfg-'));
    resetRedactPatternsCache();
  });
  afterEach(() => {
    if (prev === undefined) delete process.env[REDACT_PATTERNS_FILE_ENV];
    else process.env[REDACT_PATTERNS_FILE_ENV] = prev;
    resetRedactPatternsCache();
    safeRmSync(dir);
  });

  function useConfig(content: string): string {
    const file = join(dir, 'patterns.json');
    fs.writeFileSync(file, content, 'utf-8');
    process.env[REDACT_PATTERNS_FILE_ENV] = file;
    return file;
  }

  it('an override file adds a pattern', () => {
    useConfig(JSON.stringify([{ name: 'corp-id', regex: '\\bCORP-[0-9]{6}\\b' }]));
    expect(redactSecrets('id CORP-123456 ok')).toBe('id [REDACTED:corp-id] ok');
    expect(loadRedactPatterns().map(p => p.name)).toEqual(['corp-id']);
  });

  it('a missing file fails loudly and names the path', () => {
    const file = join(dir, 'absent.json');
    process.env[REDACT_PATTERNS_FILE_ENV] = file;
    expect(() => redactSecrets('x')).toThrow(RedactConfigError);
    expect(() => redactSecrets('x')).toThrow(file);
  });

  it('a file that is not JSON fails loudly', () => {
    useConfig('not json');
    expect(() => redactSecrets('x')).toThrow(RedactConfigError);
  });

  it('an invalid regex fails loudly and names the entry', () => {
    useConfig(JSON.stringify([{ name: 'good', regex: 'a+' }, { name: 'broken-one', regex: '([' }]));
    expect(() => redactSecrets('x')).toThrow(/broken-one/);
  });

  it('an entry without a name or a regex fails loudly', () => {
    useConfig(JSON.stringify([{ regex: 'a' }]));
    expect(() => redactSecrets('x')).toThrow(RedactConfigError);
    useConfig(JSON.stringify([{ name: 'n' }]));
    resetRedactPatternsCache();
    expect(() => redactSecrets('x')).toThrow(/n/);
  });

  it('a duplicate name or an empty-matching regex fails loudly', () => {
    useConfig(JSON.stringify([{ name: 'dup', regex: 'a' }, { name: 'dup', regex: 'b' }]));
    expect(() => redactSecrets('x')).toThrow(/dup/);
    useConfig(JSON.stringify([{ name: 'empty', regex: 'a*' }]));
    resetRedactPatternsCache();
    expect(() => redactSecrets('x')).toThrow(/empty/);
  });
});

describe('shared write helpers', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(join(tmpdir(), 'em-redact-write-'));
    delete process.env.EPISODIC_MEMORY_REDACT_SECRETS;
    resetRedactPatternsCache();
  });
  afterEach(() => safeRmSync(dir));

  it('writeRedactedCopy writes a redacted copy and leaves the source alone', () => {
    const tok = fakes['github-token'];
    const src = join(dir, 'a.jsonl');
    const dst = join(dir, 'b.jsonl');
    fs.writeFileSync(src, JSON.stringify({ m: tok }) + '\n');
    writeRedactedCopy(src, dst);
    expect(fs.readFileSync(dst, 'utf-8')).not.toContain(tok);
    expect(fs.readFileSync(src, 'utf-8')).toContain(tok);
  });

  it('writeSummaryText writes redacted text', () => {
    const tok = fakes['openai-key'];
    const dst = join(dir, 's.txt');
    writeSummaryText(dst, `The user pasted ${tok}.`);
    expect(fs.readFileSync(dst, 'utf-8')).toBe('The user pasted [REDACTED:openai-key].');
  });
});
