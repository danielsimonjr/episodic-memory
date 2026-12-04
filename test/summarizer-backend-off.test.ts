import { afterEach, describe, expect, it } from 'vitest';

import { deferralDetail } from '../src/deferral.js';
import { summarizerBackend } from '../src/ollama-backend.js';
import { callDigestModel, callLearnModel, summarizeConversation } from '../src/summarizer.js';

const KEY = 'EPISODIC_MEMORY_SUMMARIZER_BACKEND';
const saved = process.env[KEY];
afterEach(() => {
  if (saved === undefined) delete process.env[KEY];
  else process.env[KEY] = saved;
});

describe('EPISODIC_MEMORY_SUMMARIZER_BACKEND', () => {
  it('reads ollama, claude and off, ignoring letter case and spaces; unset gives ollama', () => {
    delete process.env[KEY];
    expect(summarizerBackend()).toBe('ollama');
    for (const [value, want] of [[' OFF ', 'off'], ['Claude', 'claude'], ['ollama', 'ollama'], ['', 'ollama']] as const) {
      process.env[KEY] = value;
      expect(summarizerBackend(), value).toBe(want);
    }
  });

  it('refuses an unknown value with an error that names the variable and the value', () => {
    process.env[KEY] = 'olama';
    expect(() => summarizerBackend()).toThrow(new RegExp(`${KEY}.*olama`));
  });
});

describe('the off backend', () => {
  const exchanges = [
    { id: 'e1', project: 'p', timestamp: '2026-01-01T00:00:00Z', userMessage: 'x'.repeat(200), assistantMessage: 'y'.repeat(200), archivePath: '/a.jsonl', lineStart: 1, lineEnd: 2 },
  ] as any;

  it('defers the summary, the digest and the learn call, and no request is made', async () => {
    process.env[KEY] = 'off';
    for (const call of [() => summarizeConversation(exchanges), () => callDigestModel('p'), () => callLearnModel('p')]) {
      const error = await call().catch((e: unknown) => e);
      expect(deferralDetail(error)).toMatch(/EPISODIC_MEMORY_SUMMARIZER_BACKEND=off/);
    }
  });
});
