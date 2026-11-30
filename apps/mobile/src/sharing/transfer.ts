import type { Database, SqlExecutor } from '../storage';

// Moving a phone with a transfer code (docs/specs/sharing/spec.md, SHARING-340.1 to
// 362.1; ADR-0048), for the screen and for callers outside this folder. #145: the
// implementer writes these. Until then each throws, so the acceptance tests fail on
// what they check.

/** What became of making a transfer code on the old phone (SHARING-341.1 to 344.1). */
export type CreateTransferCodeResult =
  /** Every chunk is stored: the code in its standard form, and when it expires. */
  | { outcome: 'created'; code: string; expiresAtMs: number }
  /** After the sync the phone is in no shared ledger. */
  | { outcome: 'not-in-a-group' }
  | { outcome: 'failed'; reason: 'offline' | 'unsent' | 'too-large' | 'error' };

/**
 * Syncs every shared ledger the phone is in, packs the export file and the group keys,
 * and uploads the bundle under a new transfer code.
 */
export function createTransferCode(
  database: Database,
): Promise<CreateTransferCodeResult> {
  void database;
  throw new Error('Not implemented: making a transfer code (#145)');
}

/** What the bundle's export file holds, for the confirmation (SHARING-351.1). */
export interface TransferSummary {
  exportedAtMs: number;
  groups: number;
  expenses: number;
}

/** What became of moving another phone's data here (SHARING-348.1 to 356.1). */
export type MoveResult =
  /** The data was replaced and the API finished the transfer. */
  | { outcome: 'moved' }
  /** The data was replaced, and the request that finishes the transfer has no result yet. */
  | { outcome: 'waiting' }
  /** The data was replaced, and the API refused to finish: the ledgers are read-only copies. */
  | { outcome: 'not-moved' }
  /** `confirm` said no: nothing was written. */
  | { outcome: 'cancelled' }
  /** Nothing was written. */
  | {
      outcome: 'failed';
      reason:
        | 'offline'
        | 'no-transfer'
        | 'expired'
        | 'used'
        | 'stale'
        | 'too-many-guesses'
        | 'unusable'
        | 'newer'
        | 'in-a-group'
        | 'not-written';
    };

/**
 * Asks for the transfer of `code`, downloads and checks its bundle, and once `confirm`
 * agrees replaces the local data through `replaceLocalData`, as an import does, and asks
 * the API to finish the transfer.
 */
export function moveWithTransferCode(
  database: Database,
  code: string,
  replaceLocalData: (
    replace: (transaction: SqlExecutor) => Promise<void>,
  ) => Promise<void>,
  confirm: (summary: TransferSummary) => Promise<boolean>,
): Promise<MoveResult> {
  void database;
  void code;
  void replaceLocalData;
  void confirm;
  throw new Error('Not implemented: moving with a transfer code (#145)');
}
