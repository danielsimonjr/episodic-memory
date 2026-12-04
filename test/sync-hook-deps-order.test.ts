import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { safeRmSync } from './test-utils.js';
import { DEP_SENTINELS } from '../src/deps-health.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let dir: string;
let emptyBin: string;
let probe: string;
let probeLog: string;
let logPath: string;

// PATH holds an empty directory: the hook cannot list processes (no orphan reaping) and `npm` is not found, so a repair
// of a missing package fails at once and never reaches a registry. The preload script records the arguments and the
// backend variable of every node process that the run starts. The reentrancy guard makes a started sync exit at once.
function runHook(hook: string, env: Record<string, string>) {
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH'));
  return spawnSync(process.execPath, [hook], {
    env: {
      ...inherited,
      PATH: emptyBin,
      NODE_OPTIONS: `--require "${probe.replace(/\\/g, '/')}"`,
      EM_PROBE_LOG: probeLog,
      EPISODIC_MEMORY_CONFIG_DIR: dir,
      FLEET_GPU_RESERVATION: join(dir, 'no-reservation.json'),
      EPISODIC_MEMORY_SUMMARIZER_GUARD: '1',
      EPISODIC_MEMORY_OLLAMA_URL: 'http://127.0.0.1:9',
      EPISODIC_MEMORY_OLLAMA_MODEL: '',
      ANTHROPIC_API_KEY: '',
      ...env,
    },
    input: '',
    encoding: 'utf-8',
    timeout: 60000,
  });
}

const readLog = () => (existsSync(logPath) ? readFileSync(logPath, 'utf-8') : '');
const started = () => (existsSync(probeLog) ? readFileSync(probeLog, 'utf-8') : '');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'em-hook-deps-'));
  emptyBin = join(dir, 'empty-bin');
  mkdirSync(emptyBin);
  probe = join(dir, 'probe.cjs');
  probeLog = join(dir, 'started.log');
  writeFileSync(
    probe,
    "require('fs').appendFileSync(process.env.EM_PROBE_LOG, process.argv.slice(1).join(' ') + ' backend=' + (process.env.EPISODIC_MEMORY_SUMMARIZER_BACKEND || '') + '\\n');"
  );
  logPath = join(dir, 'sync-errors.log');
});
afterEach(() => safeRmSync(dir));

describe('SessionStart sync hook: repair before any import of a package', () => {
  it('reaches the repair, and still starts the sync, in a tree without the yaml package', () => {
    // A plugin root with the real hook and the real dist, and a node_modules that holds every sentinel except yaml.
    const plugin = join(dir, 'plugin');
    mkdirSync(plugin);
    cpSync(join(ROOT, 'cli'), join(plugin, 'cli'), { recursive: true });
    cpSync(join(ROOT, 'dist'), join(plugin, 'dist'), { recursive: true });
    writeFileSync(join(plugin, 'package.json'), '{"type":"module"}');
    for (const rel of DEP_SENTINELS) {
      if (rel.startsWith('yaml/')) continue;
      mkdirSync(dirname(join(plugin, 'node_modules', rel)), { recursive: true });
      writeFileSync(join(plugin, 'node_modules', rel), '{}');
    }
    expect(existsSync(join(plugin, 'node_modules', 'yaml'))).toBe(false);

    const run = runHook(join(plugin, 'cli', 'sync-hook.js'), { EPISODIC_MEMORY_SUMMARIZER_BACKEND: 'ollama' });

    expect(run.status).toBe(0);
    const log = readLog();
    // The repair ran (it fails here, because `npm` is not on the PATH of the run). Before the fix the import of
    // `dist/ollama-backend.js` failed with ERR_MODULE_NOT_FOUND first, and the log named an unexpected error.
    expect(log).toContain('SessionStart deps repair failed');
    expect(log).not.toContain('unexpected error');
    expect(started()).toContain('sync --background');
  });
});

describe('SessionStart sync hook: an unknown backend value', () => {
  it('logs the variable and the value, and still runs the sync with the summaries off', () => {
    const run = runHook(join(ROOT, 'cli', 'sync-hook.js'), { EPISODIC_MEMORY_SUMMARIZER_BACKEND: 'bogus' });

    expect(run.status).toBe(0);
    const log = readLog();
    expect(log).toContain('EPISODIC_MEMORY_SUMMARIZER_BACKEND');
    expect(log).toContain('"bogus"');
    expect(log).toContain('summaries off');
    expect(log).not.toContain('unexpected error');
    expect(started()).toMatch(/sync --background backend=off/);
  });

  it('leaves the backend of a valid value alone', () => {
    runHook(join(ROOT, 'cli', 'sync-hook.js'), { EPISODIC_MEMORY_SUMMARIZER_BACKEND: 'claude' });
    expect(started()).toMatch(/sync --background backend=claude/);
  });
});
