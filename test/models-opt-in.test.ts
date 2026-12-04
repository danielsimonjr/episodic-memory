import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The Claude Agent SDK is mocked, so a fallback call never starts a real `claude` process.
const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }));
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }));

import { ModelsFileError } from '../src/models-file.js';
import { SummarizerNotConfiguredError, resetModelsCache, summarizeRole } from '../src/models.js';
import { callOllama, OllamaModelNotFoundError } from '../src/ollama-backend.js';
import { deferralDetail } from '../src/deferral.js';
import { callDigestModel } from '../src/summarizer.js';
import { learnAgentModel } from '../src/learn/agent-backend.js';

const FILE = (url = 'http://127.0.0.1:9', provider = 'ollama'): string => `
schema: 1
hosts:
  local: { provider: ${provider}, url: "${url}" }
  cloud: { provider: anthropic }
roles:
  summarize: { model: "alpha:1", num_ctx: 2048, host: local }
  summarize-api: { model: "api-one", host: cloud }
  summarize-api-fallback: { model: "api-two", host: cloud }
  learn-api: { model: "api-learn", host: cloud }
`;

const KEYS = [
  'EPISODIC_MEMORY_MODELS_FILE',
  'EPISODIC_MEMORY_OLLAMA_MODEL',
  'EPISODIC_MEMORY_OLLAMA_URL',
  'EPISODIC_MEMORY_OLLAMA_FALLBACK_MODEL',
  'EPISODIC_MEMORY_LEARN_OLLAMA_MODEL',
  'EPISODIC_MEMORY_SUMMARIZER_BACKEND',
];
const saved: Record<string, string | undefined> = {};
let dir: string;

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
  queryMock.mockReset();
  dir = mkdtempSync(join(tmpdir(), 'em-optin-'));
  // No request may reach a real host: the address is a closed loopback port unless a test sets another.
  process.env.EPISODIC_MEMORY_OLLAMA_URL = 'http://127.0.0.1:9';
  delete process.env.EPISODIC_MEMORY_OLLAMA_MODEL;
  delete process.env.EPISODIC_MEMORY_OLLAMA_FALLBACK_MODEL;
  delete process.env.EPISODIC_MEMORY_LEARN_OLLAMA_MODEL;
  delete process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  resetModelsCache();
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  resetModelsCache();
  rmSync(dir, { recursive: true, force: true });
});

function use(text: string): string {
  const path = join(dir, 'models.yaml');
  writeFileSync(path, text);
  process.env.EPISODIC_MEMORY_MODELS_FILE = path;
  resetModelsCache();
  return path;
}

const okFetch = (capture: Array<{ url: string; body: any }>) =>
  (async (url: string, init: any) => {
    capture.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ response: '<summary>x</summary>' }) } as any;
  }) as any;

describe('an install that has not opted in', () => {
  it('defers the work and counts no attempt when neither the backend nor the model variable is set', async () => {
    use(FILE());
    const cap: Array<{ url: string; body: any }> = [];
    const error = await callOllama('hi', { fetchImpl: okFetch(cap) }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SummarizerNotConfiguredError);
    expect(cap).toEqual([]);
    expect(deferralDetail(error)).toMatch(/EPISODIC_MEMORY_SUMMARIZER_BACKEND/);
    expect(deferralDetail(error)).toMatch(/EPISODIC_MEMORY_OLLAMA_MODEL/);
  });

  it('treats blank variables as absent', async () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND = '  ';
    process.env.EPISODIC_MEMORY_OLLAMA_MODEL = ' ';
    expect(() => summarizeRole()).toThrow(SummarizerNotConfiguredError);
  });

  it('uses the model of the file when the backend variable is set and the model variable is not', async () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND = 'ollama';
    const cap: Array<{ url: string; body: any }> = [];
    await callOllama('hi', { fetchImpl: okFetch(cap) });
    expect(cap[0]!.body.model).toBe('alpha:1');
    expect(cap[0]!.body.options.num_ctx).toBe(2048);
  });

  it('uses the model of the variable when only the model variable is set', async () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_OLLAMA_MODEL = 'beta:2';
    const cap: Array<{ url: string; body: any }> = [];
    await callOllama('hi', { fetchImpl: okFetch(cap) });
    expect(cap[0]!.body.model).toBe('beta:2');
  });

  it('does not send the work to the Claude fallback, even when a fallback model is set', async () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_OLLAMA_FALLBACK_MODEL = 'haiku';
    const error = await callDigestModel('p').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SummarizerNotConfiguredError);
    expect(queryMock).not.toHaveBeenCalled();
  });
});

describe('a configuration error does not move the work to the fallback model', () => {
  beforeEach(() => {
    process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND = 'ollama';
    process.env.EPISODIC_MEMORY_OLLAMA_FALLBACK_MODEL = 'haiku';
  });

  it('defers on a models file that fails', async () => {
    use('schema: 2\n');
    const error = await callDigestModel('p').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelsFileError);
    expect(queryMock).not.toHaveBeenCalled();
  });

  it('defers when the host does not hold the model', async () => {
    use(FILE());
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"model \'alpha:1\' not found"}', { status: 404 })));
    const error = await callDigestModel('p').catch((e: unknown) => e);
    vi.unstubAllGlobals();
    expect(error).toBeInstanceOf(OllamaModelNotFoundError);
    expect(queryMock).not.toHaveBeenCalled();
  });
});

describe('the host of the summarize role is checked when the role resolves', () => {
  beforeEach(() => {
    process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND = 'ollama';
    delete process.env.EPISODIC_MEMORY_OLLAMA_URL;
  });

  it('refuses an http address off loopback in the file, names the file value, and defers', async () => {
    use(FILE('http://192.0.2.5:11434'));
    const error = await callOllama('hi', { fetchImpl: okFetch([]) }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelsFileError);
    expect((error as Error).message).toContain('192.0.2.5');
    expect((error as Error).message).not.toContain('EPISODIC_MEMORY_OLLAMA_URL');
    expect(deferralDetail(error)).not.toBeNull();
  });

  it('refuses a summarize role whose host is not an ollama host, and defers', async () => {
    use(FILE('https://api.example.test', 'anthropic'));
    const error = await callOllama('hi', { fetchImpl: okFetch([]) }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelsFileError);
    expect((error as Error).message).toMatch(/provider/);
    expect((error as Error).message).toMatch(/ollama/);
    expect(deferralDetail(error)).not.toBeNull();
  });

  it('names the variable when the bad address comes from the variable', async () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_OLLAMA_URL = 'http://192.0.2.5:11434';
    const error = await callOllama('hi', { fetchImpl: okFetch([]) }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelsFileError);
    expect((error as Error).message).toContain('EPISODIC_MEMORY_OLLAMA_URL');
    expect(deferralDetail(error)).not.toBeNull();
  });

  it('accepts the address of the variable although the host of the role is not an ollama host', () => {
    use(FILE('https://api.example.test', 'anthropic'));
    process.env.EPISODIC_MEMORY_OLLAMA_URL = 'http://127.0.0.1:9';
    expect(summarizeRole().model).toBe('alpha:1');
  });

  it('accepts https on any host', () => {
    use(FILE('https://ollama.example.test'));
    expect(summarizeRole().host.url).toBe('https://ollama.example.test');
  });
});

describe('learnAgentModel', () => {
  it('reads the environment that the caller passes, not the process environment', () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND = 'claude';
    expect(learnAgentModel('ollama', '', 'requested', { ...process.env, EPISODIC_MEMORY_OLLAMA_MODEL: 'passed:1' })).toBe('passed:1');
  });
});
