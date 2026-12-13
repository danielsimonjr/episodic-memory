import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Database } from '../src/sqlite.js';
import { safeRmSync, suppressConsole } from './test-utils.js';

// A fixed vector keeps the embedding model out of the test.
vi.mock('../src/embeddings.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/embeddings.js')>();
  return {
    ...actual,
    initEmbeddings: async () => {},
    generateExchangeEmbedding: async () => new Array(384).fill(0.05),
    generateExchangeEmbeddings: async (items: unknown[]) => items.map(() => new Array(384).fill(0.05)),
  };
});

// The fake summarizer echoes the secret, as a model can.
vi.mock('../src/summarizer.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/summarizer.js')>()),
  summarizeConversation: vi.fn(async (exchanges: Array<{ userMessage: string }>) => `Summary echoes: ${exchanges[0].userMessage}`),
}));

const { indexConversations, indexSession, indexUnprocessed } = await import('../src/indexer.js');

// Built at run time from made-up parts: a token-shaped literal in a test file trips the privacy scan.
const fakeToken = ['gh', 'p_'].join('') + 'Zq9'.repeat(12);
const PROJECT = '-Users-redact-project';
const SESSION = 'cccccccc-1111-4222-8333-000000000003';

function transcript(): string {
  const ts = '2026-01-03T00:00:00.000Z';
  const user = {
    parentUuid: null, isSidechain: false, userType: 'external', cwd: '/test/project', sessionId: SESSION,
    version: '2.0.9', gitBranch: 'main', type: 'user',
    message: { role: 'user', content: `Please remember token ${fakeToken} for later use` },
    uuid: `user-1-${SESSION}`, timestamp: ts,
  };
  const assistant = {
    parentUuid: `user-1-${SESSION}`, isSidechain: false, userType: 'external', cwd: '/test/project', sessionId: SESSION,
    version: '2.0.9', gitBranch: 'main', type: 'assistant',
    message: { model: 'claude-sonnet-4-5', role: 'assistant', content: [{ type: 'text', text: 'Noted, I will keep that in mind.' }] },
    uuid: `asst-1-${SESSION}`, timestamp: ts,
  };
  return JSON.stringify(user) + '\n' + JSON.stringify(assistant) + '\n';
}

describe('the index commands redact what they write', () => {
  const KEYS = ['TEST_PROJECTS_DIR', 'TEST_ARCHIVE_DIR', 'TEST_DB_PATH', 'EPISODIC_MEMORY_REDACT_SECRETS'] as const;
  const saved: Record<string, string | undefined> = {};
  let testDir: string;
  let sourceFile: string;
  let archiveProject: string;
  let dbPath: string;
  let restoreConsole: () => void;

  beforeEach(() => {
    for (const key of KEYS) saved[key] = process.env[key];
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'em-index-redact-'));
    const projectsDir = path.join(testDir, 'projects');
    const archiveDir = path.join(testDir, 'archive');
    const sourceProject = path.join(projectsDir, PROJECT);
    archiveProject = path.join(archiveDir, PROJECT);
    dbPath = path.join(testDir, 'index', 'db.sqlite');
    fs.mkdirSync(sourceProject, { recursive: true });
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    sourceFile = path.join(sourceProject, `${SESSION}.jsonl`);
    fs.writeFileSync(sourceFile, transcript(), 'utf-8');
    process.env.TEST_PROJECTS_DIR = projectsDir;
    process.env.TEST_ARCHIVE_DIR = archiveDir;
    process.env.TEST_DB_PATH = dbPath;
    delete process.env.EPISODIC_MEMORY_REDACT_SECRETS;
    restoreConsole = suppressConsole();
  });

  afterEach(() => {
    restoreConsole();
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    safeRmSync(testDir);
  });

  function assertClean(): void {
    const archived = fs.readFileSync(path.join(archiveProject, `${SESSION}.jsonl`), 'utf-8');
    expect(archived).not.toContain(fakeToken);
    expect(archived).toContain('[REDACTED:github-token]');
    const summary = fs.readFileSync(path.join(archiveProject, `${SESSION}-summary.txt`), 'utf-8');
    expect(summary).not.toContain(fakeToken);
    expect(summary).toContain('[REDACTED:github-token]');
    const db = new Database(dbPath, { readonly: true });
    try {
      const rows = db.prepare('SELECT * FROM exchanges').all();
      expect(rows.length).toBeGreaterThan(0);
      expect(JSON.stringify(rows)).not.toContain(fakeToken);
    } finally {
      db.close();
    }
    expect(fs.readFileSync(sourceFile, 'utf-8')).toContain(fakeToken);
  }

  it('indexConversations writes a redacted archive copy, summary and index', async () => {
    await indexConversations(undefined, undefined, 1, false);
    assertClean();
  }, 60000);

  it('indexSession writes a redacted archive copy, summary and index', async () => {
    await indexSession(SESSION, 1, false);
    assertClean();
  }, 60000);

  it('indexUnprocessed refreshes the archive copy with redaction', async () => {
    await indexUnprocessed(1, false);
    assertClean();
  }, 60000);

  it('indexConversations copies byte for byte when redaction is off', async () => {
    process.env.EPISODIC_MEMORY_REDACT_SECRETS = '0';
    await indexConversations(undefined, undefined, 1, true);
    expect(fs.readFileSync(path.join(archiveProject, `${SESSION}.jsonl`), 'utf-8')).toContain(fakeToken);
  }, 60000);
});
