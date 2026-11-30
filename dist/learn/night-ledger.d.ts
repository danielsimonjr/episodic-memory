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
import { BudgetExhausted } from './solver.js';
/** The ledger cannot be read, written or trusted. The spend is refused. */
export declare class NightLedgerError extends BudgetExhausted {
    constructor(detail: string);
}
/** The settings of one ledger. */
export interface NightLedgerOptions {
    path: string;
    maxUsd: number;
    rolloverUtcHour: number;
    /** Test seam: the clock. */
    now?: () => Date;
}
/** The night of a time: the UTC date of the time minus the rollover hour. */
export declare function nightKey(at: Date, rolloverUtcHour: number): string;
/**
 * The shared night spend ledger of one learn step.
 * Open it with `NightLedger.open`. `reserve` checks a call against the night cap, and `settle` records its actual cost.
 */
export declare class NightLedger {
    private readonly options;
    /** Reservations that this instance made and has not settled: the night of each, for `settle`. */
    private readonly outstanding;
    private counter;
    private readonly prefix;
    private constructor();
    /**
     * Open the ledger for one step. Creates the file when it is absent, then reads it once.
     * Throws `NightLedgerError` when the location or the content is unusable.
     */
    static open(options: NightLedgerOptions): NightLedger;
    private read;
    private append;
    private currentNight;
    /** The USD that the current night has committed (spent plus reserved). */
    committedUsd(): number;
    /** Reserve `estimateUsd` against the night cap. Throws `BudgetExhausted` when the cap would pass. */
    reserve(estimateUsd: number): void;
    /**
     * Settle one call: release its reservation and add the actual cost.
     * A write failure here leaves the reservation in place, which only makes the next check stricter.
     */
    settle(actualUsd: number, reservedUsd: number): void;
}
