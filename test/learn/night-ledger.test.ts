import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { NightLedger, nightKey } from '../../src/learn/night-ledger.js';
import { BudgetExhausted, CallBudget } from '../../src/learn/solver.js';
import { learnConfig } from '../../src/learn/learn-config.js';

let dir: string;
let ledgerPath: string;
let clock: Date;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-ledger-'));
  ledgerPath = path.join(dir, 'spend.jsonl');
  clock = new Date('2026-11-30T03:00:00Z');
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function open(maxUsd = 1) {
  return NightLedger.open({ path: ledgerPath, maxUsd, rolloverUtcHour: 12, now: () => clock });
}

/** One learn step: a fresh CallBudget on the shared ledger that spends `cost` per call until it is refused. */
function runStep(ledger: NightLedger, cost: number, estimate = cost): number {
  const budget = new CallBudget(1000, 5, ledger);
  let calls = 0;
  for (;;) {
    try {
      budget.spend(estimate);
    } catch (error) {
      expect(error).toBeInstanceOf(BudgetExhausted);
      return calls;
    }
    budget.charge(cost, estimate);
    calls += 1;
  }
}

function ledgerTotal(): number {
  return fs
    .readFileSync(ledgerPath, 'utf-8')
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => JSON.parse(line) as { delta?: number })
    .reduce((sum, record) => sum + (record.delta ?? 0), 0);
}

describe('night spend cap', () => {
  it('three steps in sequence cannot spend more than the cap in total', () => {
    const results = [runStep(open(), 0.3), runStep(open(), 0.3), runStep(open(), 0.3)];
    // 0.3 per call and a $1 cap: three calls in all, none in the later steps.
    expect(results.reduce((a, b) => a + b, 0)).toBe(3);
    expect(results[1]).toBe(0);
    expect(results[2]).toBe(0);
    expect(ledgerTotal()).toBeLessThanOrEqual(1);
  });

  it('two overlapping steps cannot over-spend', () => {
    const a = new CallBudget(1000, 5, open());
    const b = new CallBudget(1000, 5, open());
    let admitted = 0;
    // Interleave: each step reserves before either settles.
    for (let i = 0; i < 5; i += 1) {
      for (const budget of [a, b]) {
        try {
          budget.spend(0.4);
          admitted += 1;
        } catch (error) {
          expect(error).toBeInstanceOf(BudgetExhausted);
        }
      }
    }
    expect(admitted).toBe(2); // 0.4 + 0.4 fits; a third reservation would pass $1
    expect(ledgerTotal()).toBeLessThanOrEqual(1);
  });

  it('a reservation that the ledger refuses is released, so a cheaper call still fits', () => {
    const budget = new CallBudget(1000, 5, open());
    budget.spend(0.7);
    expect(() => budget.spend(0.7)).toThrow(BudgetExhausted);
    expect(() => budget.spend(0.3)).not.toThrow();
  });

  it('a corrupt ledger refuses spend', () => {
    const ledger = open();
    fs.appendFileSync(ledgerPath, '{not json\n');
    const budget = new CallBudget(1000, 5, ledger);
    expect(() => budget.spend(0.01)).toThrow(/ledger/i);
    expect(() => budget.spend(0.01)).toThrow(BudgetExhausted);
  });

  it('opening a corrupt ledger throws before any call', () => {
    fs.writeFileSync(ledgerPath, 'garbage\n');
    expect(() => open()).toThrow(/ledger/i);
  });

  it('a record with a non-finite delta counts as corrupt', () => {
    open();
    fs.appendFileSync(ledgerPath, JSON.stringify({ v: 1, id: 'x', night: nightKey(clock, 12), delta: 'NaN' }) + '\n');
    expect(() => open()).toThrow(/ledger/i);
  });

  it('a ledger that vanished after open refuses spend', () => {
    const budget = new CallBudget(1000, 5, open());
    fs.rmSync(ledgerPath);
    expect(() => budget.spend(0.01)).toThrow(/ledger/i);
  });

  it('an unreadable location refuses at open', () => {
    expect(() =>
      NightLedger.open({ path: path.join(dir, 'missing-dir', 'x.jsonl'), maxUsd: 1, rolloverUtcHour: 12, now: () => clock })
    ).toThrow(/ledger/i);
  });

  it('a new night resets the total', () => {
    const ledger = open();
    expect(runStep(ledger, 0.5)).toBe(2);
    expect(runStep(ledger, 0.5)).toBe(0);
    clock = new Date('2026-11-30T12:00:01Z'); // past the 12:00 UTC rollover
    expect(runStep(ledger, 0.5)).toBe(2);
  });

  it('a settle after the rollover charges the night of its reservation', () => {
    const ledger = open();
    const budget = new CallBudget(1000, 5, ledger);
    budget.spend(0.5);
    clock = new Date('2026-11-30T12:30:00Z');
    budget.charge(0.5, 0.5);
    expect(ledger.committedUsd()).toBe(0); // the new night owes nothing for the old night's call
  });

  it('keys the night by a fixed UTC rollover, with no daylight-saving drift', () => {
    expect(nightKey(new Date('2026-03-08T11:59:59Z'), 12)).toBe('2026-03-07');
    expect(nightKey(new Date('2026-03-08T12:00:00Z'), 12)).toBe('2026-03-08');
    expect(nightKey(new Date('2026-11-01T11:59:59Z'), 12)).toBe('2026-10-31');
    expect(nightKey(new Date('2026-11-01T12:00:00Z'), 12)).toBe('2026-11-01');
  });

  it('stamps each record with a UTC offset', () => {
    const ledger = open();
    ledger.reserve(0.1);
    const lines = fs.readFileSync(ledgerPath, 'utf-8').trim().split('\n');
    const record = JSON.parse(lines[lines.length - 1]!) as { at: string };
    expect(record.at).toMatch(/Z$/);
  });
});

describe('night spend cap configuration', () => {
  it('reads the cap, the ledger path and the rollover hour from the environment', () => {
    const saved = { ...process.env };
    try {
      delete process.env.EPISODIC_MEMORY_LEARN_NIGHT_MAX_USD;
      delete process.env.EPISODIC_MEMORY_LEARN_NIGHT_LEDGER;
      delete process.env.EPISODIC_MEMORY_LEARN_NIGHT_ROLLOVER_UTC_HOUR;
      expect(learnConfig().nightMaxUsd).toBe(1);
      expect(learnConfig().nightLedgerPath).toBe('');
      expect(learnConfig().nightRolloverUtcHour).toBe(12);
      process.env.EPISODIC_MEMORY_LEARN_NIGHT_MAX_USD = '2.5';
      process.env.EPISODIC_MEMORY_LEARN_NIGHT_LEDGER = '/x/ledger.jsonl';
      process.env.EPISODIC_MEMORY_LEARN_NIGHT_ROLLOVER_UTC_HOUR = '0';
      expect(learnConfig().nightMaxUsd).toBe(2.5);
      expect(learnConfig().nightLedgerPath).toBe('/x/ledger.jsonl');
      expect(learnConfig().nightRolloverUtcHour).toBe(0);
      process.env.EPISODIC_MEMORY_LEARN_NIGHT_ROLLOVER_UTC_HOUR = '24';
      expect(learnConfig().nightRolloverUtcHour).toBe(12);
    } finally {
      for (const key of Object.keys(process.env)) {
        if (key.startsWith('EPISODIC_MEMORY_LEARN_NIGHT_')) delete process.env[key];
      }
      for (const [key, value] of Object.entries(saved)) {
        if (key.startsWith('EPISODIC_MEMORY_LEARN_NIGHT_') && value !== undefined) process.env[key] = value;
      }
    }
  });
});
