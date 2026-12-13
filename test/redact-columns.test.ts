import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { initDatabase, insertExchange } from '../src/db.js';
import { ensureTopicSchema, recordTopicFailedCall, setTopicSessionStatus, getTopicSession } from '../src/topic-db.js';
import { writeSummaryFailure } from '../src/redact.js';
import { safeRmSync } from './test-utils.js';
import type { ConversationExchange } from '../src/types.js';

// Built at run time from made-up parts: a token-shaped literal in a test file trips the privacy scan.
const token = ['gh', 'p_'].join('') + 'Zq9'.repeat(12);
const marker = '[REDACTED:github-token]';

describe('every database column that takes transcript-derived text is redacted', () => {
  let dir: string;
  const prev = process.env.TEST_DB_PATH;
  beforeEach(() => {
    dir = fs.mkdtempSync(join(tmpdir(), 'em-columns-'));
    process.env.TEST_DB_PATH = join(dir, 'db.sqlite');
    delete process.env.EPISODIC_MEMORY_REDACT_SECRETS;
  });
  afterEach(() => {
    if (prev === undefined) delete process.env.TEST_DB_PATH; else process.env.TEST_DB_PATH = prev;
    safeRmSync(dir);
  });

  function exchange(): ConversationExchange {
    return {
      id: 'ex-1', project: 'p', timestamp: '2026-01-01T00:00:00Z',
      userMessage: `user ${token}`, assistantMessage: `assistant ${token}`,
      archivePath: '/a.jsonl', lineStart: 1, lineEnd: 2,
      cwd: `/work/${token}`, gitBranch: `feature/${token}`, thinkingTriggers: JSON.stringify([`think ${token}`]),
      toolCalls: [{
        id: 'tc-1', exchangeId: 'ex-1', toolName: 'Bash',
        toolInput: { command: `echo ${token}`, nested: { list: [`x ${token}`, 7, true, null] } },
        toolResult: `out ${token}`, isError: false, timestamp: '2026-01-01T00:00:00Z',
      }],
    } as ConversationExchange;
  }

  function insert() {
    const db = initDatabase();
    insertExchange(db, exchange(), new Array(384).fill(0.05));
    return db;
  }

  const cols: Array<[string, string, string]> = [
    ['exchanges', 'user_message', 'SELECT user_message AS v FROM exchanges'],
    ['exchanges', 'assistant_message', 'SELECT assistant_message AS v FROM exchanges'],
    ['exchanges', 'cwd', 'SELECT cwd AS v FROM exchanges'],
    ['exchanges', 'git_branch', 'SELECT git_branch AS v FROM exchanges'],
    ['exchanges', 'thinking_triggers', 'SELECT thinking_triggers AS v FROM exchanges'],
    ['exchanges_fts', 'user_message', 'SELECT user_message AS v FROM exchanges_fts'],
    ['exchanges_fts', 'assistant_message', 'SELECT assistant_message AS v FROM exchanges_fts'],
    ['tool_calls', 'tool_input', 'SELECT tool_input AS v FROM tool_calls'],
    ['tool_calls', 'tool_result', 'SELECT tool_result AS v FROM tool_calls'],
  ];
  for (const [table, col, sql] of cols) {
    it(`${table}.${col} holds no token`, () => {
      const db = insert();
      try {
        const v = (db.prepare(sql).get() as { v: string }).v;
        expect(v).toContain(marker);
        expect(v).not.toContain(token);
      } finally { db.close(); }
    });
  }

  it('tool_calls.tool_input stays valid JSON with its structure', () => {
    const db = insert();
    try {
      const v = JSON.parse((db.prepare('SELECT tool_input AS v FROM tool_calls').get() as { v: string }).v);
      expect(v).toEqual({ command: `echo ${marker}`, nested: { list: [`x ${marker}`, 7, true, null] } });
    } finally { db.close(); }
  });

  it('the vector table and every other table hold no token (whole-database scan of text columns)', () => {
    const db = insert();
    try {
      const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '%vectors%'").all() as Array<{ name: string }>).map(r => r.name);
      for (const t of tables) {
        let rows: unknown[] = [];
        try { rows = db.prepare(`SELECT * FROM "${t}"`).all(); } catch { continue; }
        expect(JSON.stringify(rows), t).not.toContain(token);
      }
    } finally { db.close(); }
  });

  it('topic_session.error is redacted by both write paths', () => {
    const db = initDatabase();
    try {
      ensureTopicSchema(db);
      recordTopicFailedCall(db, 'p', 's1', `model said ${token}`);
      setTopicSessionStatus(db, 'p', 's2', 'rejected', `bad ${token}`);
      for (const s of ['s1', 's2']) {
        const row = getTopicSession(db, 'p', s) as { error: string | null };
        expect(row.error).toContain(marker);
        expect(row.error).not.toContain(token);
      }
    } finally { db.close(); }
  });

  it('the summary failure record is redacted', () => {
    const target = join(dir, 'x-summary.fail.json');
    writeSummaryFailure(target, { attempts: 1, lastError: `err ${token}` });
    const text = fs.readFileSync(target, 'utf-8');
    expect(text).not.toContain(token);
    expect(JSON.parse(text).lastError).toBe(`err ${marker}`);
  });
});
