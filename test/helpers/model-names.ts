/**
 * The matcher of the guard test: it finds a model name, or a default model server address, in the
 * text of a source file. It matches shapes, not a list of families, so a new family is found too.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
];

/**
 * Every model name in `text`: a match of a shape, or an exact value in `values` (the model names
 * of the shipped models file). Returns the matched strings.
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

/** The source files (`.ts`, `.mjs`, `.js`, `.cjs`) below each root. A root that does not exist adds none. */
export function sourceFiles(roots: readonly string[]): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(?:ts|mjs|js|cjs)$/.test(name)) out.push(p);
    }
  };
  roots.forEach(walk);
  return out;
}

/** True for a line that holds only a comment. A comment is not a default value, so the scan leaves it. */
function isCommentLine(line: string): boolean {
  return /^\s*(?:\/\/|\/\*|\*)/.test(line);
}

/** `file:line: text` for each code line of each file that holds a hit. */
export function scan(files: readonly string[], values: readonly string[]): string[] {
  const found: string[] = [];
  for (const file of files) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (isCommentLine(line)) return;
      if (modelNameHits(line, values).length > 0) found.push(`${file}:${i + 1}: ${line.trim()}`);
    });
  }
  return found;
}
