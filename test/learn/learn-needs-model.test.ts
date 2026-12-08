import { describe, expect, it } from 'vitest';
import { LEARN_OPTIONS_BY_COMMAND, learnNeedsModel } from '../../src/learn/usage.js';

describe('learnNeedsModel', () => {
  it('is true for each subcommand that calls a model', () => {
    for (const command of ['tasks', 'solve', 'bootstrap', 'improve']) expect(learnNeedsModel(command)).toBe(true);
  });

  it('is false for each subcommand that only reads or writes the stores, so a GPU reservation does not defer it', () => {
    for (const command of ['status', 'report', 'approve', 'export', 'render']) expect(learnNeedsModel(command)).toBe(false);
  });

  it('is true for an unknown subcommand, so the reservation still guards it', () => {
    expect(learnNeedsModel('zzz')).toBe(true);
    expect(learnNeedsModel('')).toBe(true);
  });

  it('classifies every known subcommand', () => {
    const known = Object.keys(LEARN_OPTIONS_BY_COMMAND).sort();
    expect(known).toEqual(['approve', 'bootstrap', 'export', 'improve', 'render', 'report', 'solve', 'status', 'tasks']);
  });
});
