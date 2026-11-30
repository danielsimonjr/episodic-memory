/**
 * The spend ledger that one night of learn steps shares.
 *
 * Each learn step (solve, bootstrap, improve) is its own process with its own `CallBudget`. The ledger is
 * the one place that adds their spend. It is an append-only JSON-lines file. Each line is a signed USD
 * delta of one night: a reservation adds its estimate, and a settlement adds the actual cost minus the
 * estimate. The sum of the deltas of a night is the money that the night has committed.
 *
 * Overlap safety: `reserve` appends its line first, then reads the whole file, and sums the lines up to
 * and including its own. The append order is the order of the file, so of two overlapping reservations
 * the later one always sees the earlier one. The pair can refuse both, and can never admit both past the
 * cap. A refused reservation appends a compensating line.
 *
 * Fail closed: a missing, unreadable or corrupt ledger refuses the spend with a `NightLedgerError`.
 * `NightLedger.open` creates the file only when the file is absent at the start of a step.
 *
 * Times are stamped in ISO 8601 UTC (`Z`). The night key uses a fixed UTC rollover hour, so a
 * daylight-saving change never moves a night.
 */

import fs from 'fs';
import { randomBytes } from 'crypto';
import { BudgetExhausted } from './solver.js';

/** The ledger cannot be read, written or trusted. The spend is refused. */
export class NightLedgerError extends BudgetExhausted {
  constructor(detail: string) {
    super(0);
    this.message = `Night spend ledger unusable, spend refused: ${detail}`;
    this.name = 'NightLedgerError';
  }
}

/** The settings of one ledger. */
export interface NightLedgerOptions {
  path: string;
  maxUsd: number;
  rolloverUtcHour: number;
  /** Test seam: the clock. */
  now?: () => Date;
}

interface LedgerRecord {
  v: 1;
  id: string;
  at: string;
  night: string;
  delta: number;
}

/** The night of a time: the UTC date of the time minus the rollover hour. */
export function nightKey(at: Date, rolloverUtcHour: number): string {
  return new Date(at.getTime() - rolloverUtcHour * 3_600_000).toISOString().slice(0, 10);
}

function parseLedger(text: string): LedgerRecord[] {
  const records: LedgerRecord[] = [];
  const lines = text.split('\n');
  if (lines[lines.length - 1] !== '') throw new NightLedgerError('the last line is not complete');
  for (const line of lines.slice(0, -1)) {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new NightLedgerError('a line is not JSON');
    }
    const record = value as Partial<LedgerRecord> | null;
    if (
      record === null ||
      typeof record !== 'object' ||
      typeof record.id !== 'string' ||
      typeof record.night !== 'string' ||
      typeof record.delta !== 'number' ||
      !Number.isFinite(record.delta)
    ) {
      throw new NightLedgerError('a line has the wrong shape');
    }
    records.push(record as LedgerRecord);
  }
  return records;
}

/**
 * The shared night spend ledger of one learn step.
 * Open it with `NightLedger.open`. `reserve` checks a call against the night cap, and `settle` records its actual cost.
 */
export class NightLedger {
  /** Reservations that this instance made and has not settled: the night of each, for `settle`. */
  private readonly outstanding: { estimate: number; night: string }[] = [];
  private counter = 0;
  private readonly prefix = `${process.pid}-${randomBytes(4).toString('hex')}`;

  private constructor(private readonly options: Required<NightLedgerOptions>) {}

  /**
   * Open the ledger for one step. Creates the file when it is absent, then reads it once.
   * Throws `NightLedgerError` when the location or the content is unusable.
   */
  static open(options: NightLedgerOptions): NightLedger {
    const ledger = new NightLedger({ ...options, now: options.now ?? (() => new Date()) });
    try {
      fs.writeFileSync(options.path, '', { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw new NightLedgerError(`cannot create ${options.path}: ${(error as Error).message}`);
      }
    }
    ledger.read();
    return ledger;
  }

  private read(): LedgerRecord[] {
    let text: string;
    try {
      text = fs.readFileSync(this.options.path, 'utf-8');
    } catch (error) {
      throw new NightLedgerError(`cannot read ${this.options.path}: ${(error as Error).message}`);
    }
    return parseLedger(text);
  }

  private append(night: string, delta: number): string {
    const id = `${this.prefix}-${(this.counter += 1)}`;
    const record: LedgerRecord = { v: 1, id, at: this.options.now().toISOString(), night, delta };
    try {
      // No O_CREAT: a ledger that vanished after `open` must fail, not be recreated empty.
      const fd = fs.openSync(this.options.path, fs.constants.O_WRONLY | fs.constants.O_APPEND);
      try {
        fs.writeSync(fd, JSON.stringify(record) + '\n');
      } finally {
        fs.closeSync(fd);
      }
    } catch (error) {
      throw new NightLedgerError(`cannot write ${this.options.path}: ${(error as Error).message}`);
    }
    return id;
  }

  private currentNight(): string {
    return nightKey(this.options.now(), this.options.rolloverUtcHour);
  }

  /** The USD that the current night has committed (spent plus reserved). */
  committedUsd(): number {
    const night = this.currentNight();
    return this.read()
      .filter(record => record.night === night)
      .reduce((sum, record) => sum + record.delta, 0);
  }

  /** Reserve `estimateUsd` against the night cap. Throws `BudgetExhausted` when the cap would pass. */
  reserve(estimateUsd: number): void {
    const estimate = Number.isFinite(estimateUsd) && estimateUsd > 0 ? estimateUsd : 0;
    const night = this.currentNight();
    const id = this.append(night, estimate);
    let total = 0;
    let found = false;
    for (const record of this.read()) {
      if (record.night === night) total += record.delta;
      if (record.id === id) {
        found = true;
        break;
      }
    }
    if (!found) throw new NightLedgerError('a line that was just written is missing');
    const before = total - estimate;
    if (before >= this.options.maxUsd || total > this.options.maxUsd) {
      this.append(night, -estimate);
      throw new BudgetExhausted(0, { used: before, max: this.options.maxUsd }, 'night');
    }
    this.outstanding.push({ estimate, night });
  }

  /**
   * Settle one call: release its reservation and add the actual cost.
   * A write failure here leaves the reservation in place, which only makes the next check stricter.
   */
  settle(actualUsd: number, reservedUsd: number): void {
    const index = this.outstanding.findIndex(entry => entry.estimate === reservedUsd);
    const night = index >= 0 ? this.outstanding.splice(index, 1)[0]!.night : this.currentNight();
    const actual = Number.isFinite(actualUsd) && actualUsd > 0 ? actualUsd : 0;
    const reserved = index >= 0 ? reservedUsd : 0;
    try {
      this.append(night, actual - reserved);
    } catch {
      // The reservation stays in the ledger. The next `reserve` fails closed or counts it.
    }
  }
}
