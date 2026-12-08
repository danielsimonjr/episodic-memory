import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { callOllama, summarizeHostOwnsGpu, GpuReservedError } from '../src/ollama-backend.js';
import { safeRmSync } from './test-utils.js';

// A host with `gpu: own` runs on a GPU that no other agent reserves, so the fleet reservation does
// not hold its requests. A host without the key keeps the old rule. The URL is a closed port.

const KEYS = ['EPISODIC_MEMORY_SUMMARIZER_BACKEND', 'EPISODIC_MEMORY_OLLAMA_URL', 'EPISODIC_MEMORY_OLLAMA_MODEL',
  'EPISODIC_MEMORY_MODELS_FILE', 'FLEET_GPU_RESERVATION', 'EPISODIC_MEMORY_API_TIMEOUT_MS'];
const saved: Record<string, string | undefined> = {};
for (const k of KEYS) saved[k] = process.env[k];
let dir: string;

function models(hostExtra: string): string {
  const path = join(dir, `models-${Math.random().toString(36).slice(2)}.yaml`);
  writeFileSync(path, `schema: 1
hosts:
  box: { provider: ollama, url: "http://127.0.0.1:9"${hostExtra} }
roles:
  summarize: { model: "gemma3:4b", num_ctx: 8192, host: box }
`);
  return path;
}

function capture(seen: { body?: string; aborted?: boolean }): typeof fetch {
  return (async (_url: string, init: RequestInit) => {
    seen.body = String(init.body);
    return { ok: true, status: 200, json: async () => ({ response: '<summary>done</summary>' }) };
  }) as unknown as typeof fetch;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'em-own-gpu-'));
  for (const k of KEYS) delete process.env[k];
  process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND = 'ollama';
  const reservation = join(dir, 'gpu-reserved.json');
  writeFileSync(reservation, JSON.stringify({ holder: 'Starship' }));
  process.env.FLEET_GPU_RESERVATION = reservation;
});

afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  safeRmSync(dir);
});

describe('a summarize host with its own GPU', () => {
  it('calls the model while the fleet GPU is reserved', async () => {
    process.env.EPISODIC_MEMORY_MODELS_FILE = models(', gpu: own');
    const seen: { body?: string } = {};
    await expect(callOllama('x', { fetchImpl: capture(seen) })).resolves.toBe('<summary>done</summary>');
    expect(JSON.parse(seen.body!).model).toBe('gemma3:4b');
    expect(summarizeHostOwnsGpu()).toBe(true);
  });

  it('still waits for the reservation when the host has no gpu key (shared is the default)', async () => {
    process.env.EPISODIC_MEMORY_MODELS_FILE = models('');
    await expect(callOllama('x', { fetchImpl: capture({}) })).rejects.toBeInstanceOf(GpuReservedError);
    expect(summarizeHostOwnsGpu()).toBe(false);
  });

  it('counts a models file that fails to load as the shared GPU', () => {
    process.env.EPISODIC_MEMORY_MODELS_FILE = join(dir, 'missing.yaml');
    expect(summarizeHostOwnsGpu()).toBe(false);
  });

  it('uses timeout_ms of the host, and the variable replaces it', async () => {
    process.env.EPISODIC_MEMORY_MODELS_FILE = models(', gpu: own, timeout_ms: 5');
    const slow = (async (_u: string, init: RequestInit) => new Promise((_r, rej) => {
      init.signal!.addEventListener('abort', () => rej(new Error('aborted by the time limit')));
    })) as unknown as typeof fetch;
    await expect(callOllama('x', { fetchImpl: slow })).rejects.toThrow(/aborted|time/i);
    process.env.EPISODIC_MEMORY_API_TIMEOUT_MS = '60000';
    await expect(callOllama('x', { fetchImpl: capture({}) })).resolves.toBe('<summary>done</summary>');
  });
});
