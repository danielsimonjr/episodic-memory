import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ModelsFileError } from '../src/models-file.js';
import {
  OLLAMA_NUM_CTX_ENV,
  apiModel,
  learnOllamaModel,
  ollamaHostUrl,
  resetModelsCache,
  summarizeRole,
} from '../src/models.js';
import { callOllama } from '../src/ollama-backend.js';
import { deferralDetail } from '../src/deferral.js';
import { digestModelLabel, resolveLearnModels } from '../src/summarizer.js';

const FILE = (extra = ''): string => `
schema: 1
hosts:
  local: { provider: ollama, url: "http://127.0.0.1:9" }
  cloud: { provider: anthropic }
roles:
  summarize: { model: "alpha:1", num_ctx: 2048, host: local }
  summarize-api: { model: "api-one", host: cloud }
  summarize-api-fallback: { model: "api-two", host: cloud }
  learn-api: { model: "api-learn", host: cloud }
${extra}`;

const KEYS = [
  'EPISODIC_MEMORY_MODELS_FILE',
  'EPISODIC_MEMORY_OLLAMA_MODEL',
  'EPISODIC_MEMORY_OLLAMA_URL',
  OLLAMA_NUM_CTX_ENV,
  'EPISODIC_MEMORY_API_MODEL',
  'EPISODIC_MEMORY_API_MODEL_FALLBACK',
  'EPISODIC_MEMORY_LEARN_MODEL',
  'EPISODIC_MEMORY_SUMMARIZER_BACKEND',
];

let dir: string;
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
  dir = mkdtempSync(join(tmpdir(), 'em-models-'));
  resetModelsCache();
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  resetModelsCache();
  rmSync(dir, { recursive: true, force: true });
});

/** Write a models file, point the variable at it and return the path. */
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

describe('the summarize role', () => {
  it('comes from the file when no variable is set, and a blank variable counts as absent', () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_OLLAMA_MODEL = '  ';
    process.env[OLLAMA_NUM_CTX_ENV] = '';
    const role = summarizeRole();
    expect(role.model).toBe('alpha:1');
    expect(role.num_ctx).toBe(2048);
  });

  it('is replaced by the variables of the tool', () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_OLLAMA_MODEL = 'beta:2';
    process.env[OLLAMA_NUM_CTX_ENV] = '512';
    const role = summarizeRole();
    expect(role.model).toBe('beta:2');
    expect(role.num_ctx).toBe(512);
  });

  it('refuses an invalid context length and names the variable and the value', () => {
    use(FILE());
    process.env[OLLAMA_NUM_CTX_ENV] = 'many';
    expect(() => summarizeRole()).toThrow(new RegExp(`${OLLAMA_NUM_CTX_ENV}.*many`));
  });

  it('is an error that names the role and the path when the file does not hold the role', () => {
    const path = use('schema: 1\nhosts:\n  local: { provider: ollama, url: "http://127.0.0.1:9" }\nroles:\n  other: { model: "x:1", num_ctx: 1, host: local }\n');
    expect(() => summarizeRole()).toThrow(ModelsFileError);
    expect(() => summarizeRole()).toThrow(/role "summarize"/);
    expect(() => summarizeRole()).toThrow(path);
  });

  it('is an error that names the path when the file is missing', () => {
    const path = join(dir, 'none.yaml');
    process.env.EPISODIC_MEMORY_MODELS_FILE = path;
    resetModelsCache();
    expect(() => summarizeRole()).toThrow(ModelsFileError);
    expect(() => summarizeRole()).toThrow(/none\.yaml/);
  });

  it('reads the file one time for a path, until the cache is reset', () => {
    const path = use(FILE());
    expect(summarizeRole().model).toBe('alpha:1');
    writeFileSync(path, FILE().replace('alpha:1', 'gamma:3'));
    expect(summarizeRole().model).toBe('alpha:1');
    resetModelsCache();
    expect(summarizeRole().model).toBe('gamma:3');
  });
});

describe('the host address', () => {
  it('comes from the variable, then the host of the role, and a blank variable counts as absent', () => {
    use(FILE());
    const role = summarizeRole();
    expect(ollamaHostUrl(role)).toBe('http://127.0.0.1:9');
    process.env.EPISODIC_MEMORY_OLLAMA_URL = ' ';
    expect(ollamaHostUrl(role)).toBe('http://127.0.0.1:9');
    process.env.EPISODIC_MEMORY_OLLAMA_URL = 'http://127.0.0.1:7';
    expect(ollamaHostUrl(role)).toBe('http://127.0.0.1:7');
  });
});

describe('callOllama', () => {
  it('sends the model, the context length and the host of the role', async () => {
    use(FILE());
    delete process.env.EPISODIC_MEMORY_OLLAMA_URL;
    const cap: Array<{ url: string; body: any }> = [];
    await callOllama('hi', { fetchImpl: okFetch(cap) });
    expect(cap[0]!.url).toBe('http://127.0.0.1:9/api/generate');
    expect(cap[0]!.body.model).toBe('alpha:1');
    expect(cap[0]!.body.options).toEqual({ temperature: 0, num_ctx: 2048 });
  });

  it('lets an explicit caller option win over the context length of the role', async () => {
    use(FILE());
    const cap: Array<{ url: string; body: any }> = [];
    await callOllama('hi', { fetchImpl: okFetch(cap), numCtx: 777 });
    expect(cap[0]!.body.options.num_ctx).toBe(777);
  });

  it('sends the context length of the variable', async () => {
    use(FILE());
    process.env[OLLAMA_NUM_CTX_ENV] = '999';
    const cap: Array<{ url: string; body: any }> = [];
    await callOllama('hi', { fetchImpl: okFetch(cap) });
    expect(cap[0]!.body.options.num_ctx).toBe(999);
  });

  it('fails with the path of an invalid file, sends no request, and the failure is a deferral', async () => {
    const path = use('schema: 2\n');
    const cap: Array<{ url: string; body: any }> = [];
    const error = await callOllama('hi', { fetchImpl: okFetch(cap) }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelsFileError);
    expect((error as Error).message).toContain(path);
    expect(cap).toEqual([]);
    expect(deferralDetail(error)).toContain(path);
  });
});

describe('the hosted roles', () => {
  it('come from the file, and the variables replace them', () => {
    use(FILE());
    expect(apiModel('summarize-api')).toBe('api-one');
    expect(apiModel('summarize-api-fallback')).toBe('api-two');
    expect(resolveLearnModels()).toEqual({ model: 'api-learn', fallbackModel: 'api-two' });
    process.env.EPISODIC_MEMORY_API_MODEL = 'env-one';
    process.env.EPISODIC_MEMORY_API_MODEL_FALLBACK = 'env-two';
    process.env.EPISODIC_MEMORY_LEARN_MODEL = 'env-learn';
    expect(apiModel('summarize-api', 'env-one')).toBe('env-one');
    expect(resolveLearnModels()).toEqual({ model: 'env-learn', fallbackModel: 'env-two' });
  });

  it('the digest label names the role model of the backend', () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND = 'claude';
    expect(digestModelLabel()).toBe('api-one');
    process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND = 'ollama';
    expect(digestModelLabel()).toBe('alpha:1');
  });
});

describe('the learn model of the ollama backend', () => {
  it('is the learn variable, then the summarize variable, then the model of the role', () => {
    use(FILE());
    expect(learnOllamaModel({ ...process.env })).toBe('alpha:1');
    expect(learnOllamaModel({ ...process.env, EPISODIC_MEMORY_OLLAMA_MODEL: 'beta:2' })).toBe('beta:2');
    expect(learnOllamaModel({ ...process.env, EPISODIC_MEMORY_OLLAMA_MODEL: 'beta:2', EPISODIC_MEMORY_LEARN_OLLAMA_MODEL: 'gamma:3' })).toBe('gamma:3');
  });
});

describe('the shipped models file', () => {
  it('holds every role that the code asks for, on a host of the right provider', async () => {
    const { readModelsFile, resolveRole, shippedModelsPath } = await import('../src/models-file.js');
    const m = await import('../src/models.js');
    const file = readModelsFile(shippedModelsPath());
    expect(resolveRole(file, m.ROLE_SUMMARIZE).host.provider).toBe('ollama');
    expect(resolveRole(file, m.ROLE_SUMMARIZE).num_ctx).toBeGreaterThan(0);
    for (const role of [m.ROLE_SUMMARIZE_API, m.ROLE_SUMMARIZE_API_FALLBACK, m.ROLE_LEARN_API]) {
      expect(resolveRole(file, role).host.provider, role).toBe('anthropic');
    }
    expect(resolveRole(file, m.ROLE_CODEX_E2E).host.provider).toBe('openai');
  });
});

describe('the context length of a replaced model', () => {
  it('is not the context length of the file: the length belongs to the model of the file', async () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_OLLAMA_MODEL = 'beta:2';
    expect(summarizeRole().num_ctx).toBeUndefined();
    const cap: Array<{ url: string; body: any }> = [];
    await callOllama('hi', { fetchImpl: okFetch(cap) });
    expect(cap[0]!.body.model).toBe('beta:2');
    expect(cap[0]!.body.options).toEqual({ temperature: 0 });
  });

  it('is kept when the variable names the model of the file, and a named length applies to any model', () => {
    use(FILE());
    process.env.EPISODIC_MEMORY_OLLAMA_MODEL = 'alpha:1';
    expect(summarizeRole().num_ctx).toBe(2048);
    process.env.EPISODIC_MEMORY_OLLAMA_MODEL = 'beta:2';
    process.env[OLLAMA_NUM_CTX_ENV] = '512';
    expect(summarizeRole().num_ctx).toBe(512);
  });
});

describe('a host that does not hold the model', () => {
  it('defers the work, and counts no attempt, on an HTTP 404 that says the model is not found', async () => {
    use(FILE());
    const { OllamaModelNotFoundError } = await import('../src/ollama-backend.js');
    const notFound = (async () =>
      ({ ok: false, status: 404, text: async () => '{"error":"model \'alpha:1\' not found"}' }) as any) as any;
    const error = await callOllama('hi', { fetchImpl: notFound }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OllamaModelNotFoundError);
    expect(deferralDetail(error)).toMatch(/does not hold the model alpha:1/);
  });

  it('keeps every other HTTP 404 a plain failed attempt', async () => {
    use(FILE());
    const { OllamaModelNotFoundError } = await import('../src/ollama-backend.js');
    const other = (async () => ({ ok: false, status: 404, text: async () => 'page missing' }) as any) as any;
    const error = await callOllama('hi', { fetchImpl: other }).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(OllamaModelNotFoundError);
    expect(deferralDetail(error)).toBeNull();
  });
});
