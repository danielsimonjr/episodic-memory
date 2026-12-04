/**
 * The matcher of the guard test: it finds a model name, or a server address, in the code of a
 * source file. It matches shapes, not a list of families, so a new family is found too.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** The shapes of a model name. */
const SHAPES: RegExp[] = [
  // An Ollama tag: name:tag where the tag holds a digit (phi4:14b, llama3.2:3b, qwen3-embedding:8b).
  // A URL scheme or a host name before a port is not a tag.
  // The name is lower case, as every Ollama name is. Text such as `arXiv:2610.22273` is not a tag.
  /(?<![/\w.-])(?!https?:|localhost:|file:|node:|bun:|data:)[a-z][a-z0-9._-]*:(?=[a-z0-9._-]*\d)[a-z0-9._-]+/g,
  // A hosted model name: o1, o3-mini, gpt-..., gemini-..., claude-...
  /\bo\d+(?:-[a-z]+)?\b/gi,
  /\b(?:gpt|gemini)-[a-z0-9]/gi,
  // A Claude model id has a family word or a version after `claude-`. A package name such as
  // `claude-agent-sdk` and a file name such as `claude-bin` are not model ids.
  /\bclaude-(?:opus|sonnet|haiku|fable|mythos|instant|\d)/gi,
  // The default address of an Ollama server.
  /\b11434\b/g,
  // Every address literal: a server on any host and any port. The allow list holds the few that are not a model server.
  /https?:\/\/[^\s'"`)>\]]*/gi,
];

/**
 * Every model name or address in `text`: a match of a shape, or an exact value in `values` (the
 * model names of the shipped models file). Returns the matched strings.
 */
export function modelNameHits(text: string, values: readonly string[] = []): string[] {
  const hits: string[] = [];
  for (const shape of SHAPES) {
    for (const m of text.matchAll(shape)) hits.push(m[0]);
  }
  for (const v of values) {
    if (v && text.includes(v)) hits.push(v);
  }
  return hits;
}

/**
 * The source files (`.ts`, `.mjs`, `.js`, `.cjs`) below each root.
 *
 * @throws Error when a root does not exist or is not a folder. A guard that skips a missing folder scans nothing and passes.
 */
export function sourceFiles(roots: readonly string[]): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(?:ts|mjs|js|cjs)$/.test(name)) out.push(p);
    }
  };
  for (const root of roots) {
    let isDir = false;
    try {
      isDir = statSync(root).isDirectory();
    } catch {
      isDir = false;
    }
    if (!isDir) throw new Error(`guard root is missing or is not a folder: ${root}`);
    walk(root);
  }
  return out;
}

/**
 * `text` without its comments, with every line break kept, so a line number stays the same.
 *
 * The scan reads strings: the quote characters `'`, `"` and a backtick start a string, and a `//` or a block
 * comment opener inside a string is text. A `'` or `"` string ends at the end of its line.
 * A comment that follows code on the same line is removed, and the code stays.
 */
export function stripComments(text: string): string {
  let out = '';
  let i = 0;
  let quote: string | null = null;
  while (i < text.length) {
    const c = text[i]!;
    const next = text[i + 1];
    if (quote) {
      out += c;
      if (c === '\\' && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (c === quote || (c === '\n' && quote !== '`')) quote = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      quote = c;
      out += c;
      i++;
    } else if (c === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (c === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        if (text[i] === '\n') out += '\n';
        i++;
      }
      i += 2;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** One line of code that holds a hit. */
export interface Hit {
  /** The path relative to the root, with `/` as separator. */
  file: string;
  line: number;
  /** The trimmed text of the line, comments removed. */
  text: string;
}

/**
 * Each code line of each file that holds a hit. A `.json` file has no comments and is read as it is.
 *
 * @param base The folder that the `file` of a hit is relative to.
 */
export function scan(files: readonly string[], values: readonly string[], base = ''): Hit[] {
  const found: Hit[] = [];
  for (const file of files) {
    const raw = readFileSync(file, 'utf8');
    const code = file.endsWith('.json') ? raw : stripComments(raw);
    code.split('\n').forEach((line, i) => {
      if (modelNameHits(line, values).length > 0) {
        found.push({ file: (base ? relative(base, file) : file).replace(/\\/g, '/'), line: i + 1, text: line.trim() });
      }
    });
  }
  return found;
}

/** An accepted line. The entry holds the exact text of one line. */
export interface Allowed {
  file: string;
  text: string;
  reason: string;
}

/**
 * Remove the accepted hits.
 *
 * @returns `rest`: the hits that no entry accepts. `bad`: one message for each entry that matches no hit or more than one hit, or that has no reason.
 */
export function applyAllowed(hits: readonly Hit[], allowed: readonly Allowed[]): { rest: Hit[]; bad: string[] } {
  const bad: string[] = [];
  const taken = new Set<Hit>();
  for (const a of allowed) {
    if (!a.reason.trim()) bad.push(`${a.file}: ${a.text}: the entry has no reason`);
    const matches = hits.filter((h) => h.file === a.file && h.text === a.text);
    if (matches.length !== 1) bad.push(`${a.file}: ${a.text}: the entry matches ${matches.length} lines, not 1`);
    matches.forEach((h) => taken.add(h));
  }
  return { rest: hits.filter((h) => !taken.has(h)), bad };
}
