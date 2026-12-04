/**
 * The guard: no source file holds a model name or a model-server address. The shipped
 * `models.yaml` is the only place that names them.
 *
 * The matcher finds shapes, so a new model family is found without a change to this test. It also
 * finds each model value of the shipped models file. It scans `src/`, `tools/`, `scripts/`, `cli/` and
 * every plugin manifest. Benchmark tables, test fixtures and the examples of the documents are
 * not defaults, and the scan leaves them.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readModelsFile, shippedModelsPath } from '../src/models-file.js';
import { modelNameHits, scan, sourceFiles } from './helpers/model-names.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The plugin manifests, and the other files that start a model or name a server. */
const MANIFESTS = [
  '.mcp.json',
  'hooks/hooks.json',
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
  '.codex-plugin/plugin.json',
  '.agents/plugins/marketplace.json',
].map((p) => join(ROOT, p));

/** A line that the scan accepts. Each entry needs a written reason. */
const ALLOWED: ReadonlyArray<{ file: string; line: RegExp; reason: string }> = [
  {
    file: 'scripts/claude-e2e.js',
    line: /npm run test:claude-e2e/,
    reason: 'The text names an npm script. The script name ends in `e2e`, which the tag shape reads as a version.',
  },
  {
    file: 'scripts/codex-e2e.js',
    line: /npm run test:codex-e2e/,
    reason: 'The text names an npm script. The script name ends in `e2e`, which the tag shape reads as a version.',
  },
];

describe('the matcher', () => {
  it('finds a family that no list names', () => {
    for (const text of ['phi4:14b', 'mistral-nemo:12b', 'llama3.2:3b', 'x = "granite3.3:8b"']) {
      expect(modelNameHits(text), text).not.toEqual([]);
    }
  });

  it('finds a hosted model name', () => {
    for (const text of ['o3', 'o4-mini', 'gpt-5', 'gemini-3-pro', 'claude-opus-5-5', 'claude-3-haiku']) {
      expect(modelNameHits(text), text).not.toEqual([]);
    }
  });

  it('finds a value of the models file, and the default address', () => {
    expect(modelNameHits('const m = "my-private-model";', ['my-private-model'])).toEqual(['my-private-model']);
    expect(modelNameHits("'http://127.0.0.1:11434'")).toEqual(['11434']);
  });

  it('does not flag ordinary code', () => {
    for (const text of [
      "import { x } from 'node:fs';", 'const url = "http://example.test/a";', 'localhost:8080',
      'a ? b : c', 'type T = { a: string; b: number }', 'case 1: return x;', 'for (let o = 0; o < n; o++)',
      "import { query } from '@anthropic-ai/claude-agent-sdk';", "import { x } from './claude-bin.js';",
    ]) {
      expect(modelNameHits(text), text).toEqual([]);
    }
  });

  it('finds a hit in a file on disk', () => {
    const dir = mkdtempSync(join(tmpdir(), 'em-guard-'));
    const file = join(dir, 'sample.ts');
    writeFileSync(file, 'const a = 1;\nconst m = "phi4:14b";\n');
    const found = scan(sourceFiles([dir]), []);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('sample.ts:2');
  });
});

describe('no source file holds a model name', () => {
  it('holds none in src/, tools/, scripts/, cli/ or a plugin manifest, and none of the model values of the shipped models file', () => {
    const values = Object.values(readModelsFile(shippedModelsPath()).roles).map((r) => r.model);
    expect(values.length).toBeGreaterThan(0);
    const files = [
      ...sourceFiles(['src', 'tools', 'scripts', 'cli'].map((d) => join(ROOT, d))),
      ...MANIFESTS.filter((p) => existsSync(p)),
    ];
    expect(files.length).toBeGreaterThan(0);
    const hits = scan(files, values).filter(
      (hit) => !ALLOWED.some((a) => hit.replace(/\\/g, '/').includes(a.file) && a.line.test(hit)),
    );
    expect(hits).toEqual([]);
  });
});
