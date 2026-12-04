/**
 * The guard: no source file holds a model name or a server address. The shipped `models.yaml` is
 * the only place that names them.
 *
 * The matcher finds shapes, so a new model family is found without a change to this test. It also
 * finds each model value of the shipped models file, and every http or https address literal. It
 * scans `src/`, `scripts/`, `cli/` (the hook scripts are in `cli/`) and every plugin manifest. The
 * scan reads code only: comments are removed (string-aware). Benchmark tables, test fixtures and
 * the examples of the documents are not defaults, and the scan leaves them.
 *
 * A line that the scan accepts has its own entry in `ALLOWED`: the file, the exact text of the
 * line, and a reason. An entry must match exactly one line.
 */
import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readModelsFile, shippedModelsPath } from '../src/models-file.js';
import { applyAllowed, modelNameHits, scan, sourceFiles, stripComments, type Allowed } from './helpers/model-names.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The folders of the scan, with the least number of files that each holds. A folder that shrinks below its floor fails the test. */
const FOLDERS: ReadonlyArray<{ dir: string; floor: number }> = [
  { dir: 'src', floor: 114 },
  { dir: 'scripts', floor: 5 },
  { dir: 'cli', floor: 8 },
];

/** The plugin manifests. Each one must exist. */
const MANIFESTS = [
  '.mcp.json',
  'hooks/hooks.json',
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
  '.codex-plugin/plugin.json',
  '.agents/plugins/marketplace.json',
];

/** A line that the scan accepts. */
const ALLOWED: readonly Allowed[] = [
  {
    file: "src/embedding-model.ts",
    text: "const DEFAULT_ENDPOINT = 'https://huggingface.co';",
    reason: "The download host of the pinned embedding model. The embedding model runs in process and is outside models.yaml.",
  },
  {
    file: "src/markdown-html.ts",
    text: "if (head.startsWith('https://')) {",
    reason: "A check of the scheme of a link in rendered Markdown. It is not an address.",
  },
  {
    file: "src/markdown-html.ts",
    text: "return head.startsWith('http://') ? 7 : 0;",
    reason: "A check of the scheme of a link in rendered Markdown. It is not an address.",
  },
  {
    file: "scripts/claude-e2e.js",
    text: "die('this test uses real Claude Code auth. Re-run with EPISODIC_MEMORY_RUN_CLAUDE_E2E=1 npm run test:claude-e2e');",
    reason: "The text names an npm script. The script name ends in `e2e`, which the tag shape reads as a version.",
  },
  {
    file: "scripts/codex-e2e.js",
    text: "die('this test uses a real Codex session. Re-run with EPISODIC_MEMORY_RUN_CODEX_E2E=1 npm run test:codex-e2e');",
    reason: "The text names an npm script. The script name ends in `e2e`, which the tag shape reads as a version.",
  },
  {
    file: ".claude-plugin/plugin.json",
    text: "\"homepage\": \"https://github.com/obra/episodic-memory\",",
    reason: "The project page of this package, in the plugin manifest. It is not a model server.",
  },
  {
    file: ".claude-plugin/plugin.json",
    text: "\"repository\": \"https://github.com/obra/episodic-memory\",",
    reason: "The project page of this package, in the plugin manifest. It is not a model server.",
  },
  {
    file: ".codex-plugin/plugin.json",
    text: "\"homepage\": \"https://github.com/obra/episodic-memory\",",
    reason: "The project page of this package, in the plugin manifest. It is not a model server.",
  },
  {
    file: ".codex-plugin/plugin.json",
    text: "\"repository\": \"https://github.com/obra/episodic-memory\",",
    reason: "The project page of this package, in the plugin manifest. It is not a model server.",
  },
  {
    file: ".codex-plugin/plugin.json",
    text: "\"websiteURL\": \"https://github.com/obra/episodic-memory\",",
    reason: "The project page of this package, in the plugin manifest. It is not a model server.",
  },
  {
    file: ".codex-plugin/plugin.json",
    text: "\"privacyPolicyURL\": \"https://github.com/obra/episodic-memory\",",
    reason: "The project page of this package, in the plugin manifest. It is not a model server.",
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

  it('finds a value of the models file, and an address on any port', () => {
    expect(modelNameHits('const m = "my-private-model";', ['my-private-model'])).toEqual(['my-private-model']);
    expect(modelNameHits("'http://127.0.0.1:11434'")).toContain('11434');
    for (const text of ["'http://127.0.0.1:8080'", '"https://models.example.test/v1"', 'fetch(`http://10.1.2.3:9999/api`)']) {
      expect(modelNameHits(text), text).not.toEqual([]);
    }
  });

  it('does not flag ordinary code', () => {
    for (const text of [
      "import { x } from 'node:fs';", 'localhost:8080',
      'a ? b : c', 'type T = { a: string; b: number }', 'case 1: return x;', 'for (let o = 0; o < n; o++)',
      "import { query } from '@anthropic-ai/claude-agent-sdk';", "import { x } from './claude-bin.js';",
    ]) {
      expect(modelNameHits(text), text).toEqual([]);
    }
  });

  it('finds a hit in a file on disk, with its line', () => {
    const dir = mkdtempSync(join(tmpdir(), 'em-guard-'));
    writeFileSync(join(dir, 'sample.ts'), 'const a = 1;\nconst m = "phi4:14b";\n');
    const found = scan(sourceFiles([dir]), [], dir);
    expect(found).toEqual([{ file: 'sample.ts', line: 2, text: 'const m = "phi4:14b";' }]);
  });
});

describe('the comment filter', () => {
  it('removes line and block comments and keeps the line numbers', () => {
    const text = '// phi4:14b\nconst a = 1; // llama3.2:3b\n/* gpt-5\n   gemini-3-pro */ const b = 2;\n/** o3 */\n';
    const code = stripComments(text);
    expect(modelNameHits(code)).toEqual([]);
    expect(code.split('\n')).toHaveLength(text.split('\n').length);
    expect(code).toContain('const a = 1;');
    expect(code).toContain('const b = 2;');
  });

  it('keeps a comment opener inside a string, so the code after it is still read', () => {
    for (const text of [
      'const u = "http://x.test/a"; const m = "phi4:14b";',
      "const p = '//'; const m = 'phi4:14b';",
      'const s = "/*"; const m = "phi4:14b"; const t = "*/";',
      'const t = `// ${a}`; const m = `phi4:14b`;',
    ]) {
      expect(modelNameHits(stripComments(text)), text).not.toEqual([]);
    }
  });

  it('reads code that follows a comment on the next line', () => {
    expect(modelNameHits(stripComments('// note\nconst m = "phi4:14b";'))).toEqual(['phi4:14b']);
  });
});

describe('the allow list', () => {
  const hit = { file: 'a.ts', line: 3, text: 'const u = "https://x.test";' };

  it('accepts a hit that one entry matches exactly', () => {
    const r = applyAllowed([hit], [{ file: 'a.ts', text: hit.text, reason: 'a link' }]);
    expect(r).toEqual({ rest: [], bad: [] });
  });

  it('fails an entry that matches no line, more than one line, or has no reason', () => {
    expect(applyAllowed([hit], [{ file: 'a.ts', text: 'other', reason: 'x' }]).bad).toHaveLength(1);
    expect(applyAllowed([hit, { ...hit, line: 9 }], [{ file: 'a.ts', text: hit.text, reason: 'x' }]).bad).toHaveLength(1);
    expect(applyAllowed([hit], [{ file: 'a.ts', text: hit.text, reason: ' ' }]).bad).toHaveLength(1);
  });

  it('keeps the hit of a file that no entry names', () => {
    expect(applyAllowed([hit], [{ file: 'b.ts', text: hit.text, reason: 'x' }]).rest).toEqual([hit]);
  });
});

describe('the roots', () => {
  it('fails on a root that does not exist', () => {
    expect(() => sourceFiles([join(ROOT, 'no-such-folder')])).toThrow(/missing/);
  });
});

describe('no source file holds a model name or a server address', () => {
  const files = FOLDERS.map((f) => ({ ...f, files: sourceFiles([join(ROOT, f.dir)]) }));

  it('scans at least the files that each folder held when the guard was written', () => {
    for (const f of files) expect(f.files.length, f.dir).toBeGreaterThanOrEqual(f.floor);
  });

  it('reads the hook scripts that the hook manifest starts', () => {
    const scanned = new Set(files.flatMap((f) => f.files).map((p) => p.replace(/\\/g, '/')));
    const manifest = readFileSync(join(ROOT, 'hooks/hooks.json'), 'utf8');
    const scripts = [...manifest.matchAll(/cli\/[\w.-]+\.js/g)].map((m) => m[0]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const s of scripts) expect(scanned.has(join(ROOT, s).replace(/\\/g, '/')), s).toBe(true);
  });

  it('holds none in src/, scripts/, cli/ or a plugin manifest, and none of the model values of the shipped models file', () => {
    const values = Object.values(readModelsFile(shippedModelsPath()).roles).map((r) => r.model);
    expect(values.length).toBeGreaterThan(0);
    const all = [...files.flatMap((f) => f.files), ...MANIFESTS.map((p) => join(ROOT, p))];
    const { rest, bad } = applyAllowed(scan(all, values, ROOT), ALLOWED);
    expect(bad).toEqual([]);
    expect(rest).toEqual([]);
  });
});
