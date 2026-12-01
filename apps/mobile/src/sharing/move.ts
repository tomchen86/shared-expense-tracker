import type { Database, SqlExecutor } from '../storage';
import type { TransferSummary } from './transfer';

// Moving to a new phone from a QR code the new phone shows (docs/specs/sharing/spec.md,
// SHARING-340.2 to 385.1; ADR-0051). `receiveMove` and `sendMove` are what the sharing
// capability gives the two sides of Move to a New Phone, and what the tests against the
// real API call. They are stubs: the implementer writes them, and removes
// `createTransferCode` and `moveWithTransferCode` together with the transfer code.

/** What the new phone's side tells its screen, and asks of it. */
export interface ReceiveMoveSteps {
  /**
   * The pairing code to show as a QR code, once the transfer is open on the API and the
   * phone is connected to its room (SHARING-373.1).
   */
  showPairing(pairing: string): void;
  /** The six digits to show, once an old phone has connected (SHARING-378.1). */
  showCode(code: string): void;
  /** Asks the user whether the bundle's data may replace this phone's (SHARING-351.2). */
  confirm(summary: TransferSummary): Promise<boolean>;
  /** Runs the replacement in one transaction of the phone's database (SHARING-352.2). */
  replaceLocalData(
    replace: (transaction: SqlExecutor) => Promise<void>,
  ): Promise<void>;
}

/** What became of receiving a move (SHARING-348.2 to 356.2). */
export type ReceiveMoveResult =
  /** The data was replaced and the API finished the transfer. */
  | { outcome: 'moved' }
  /** The data was replaced, and the request that finishes the transfer has no result yet. */
  | { outcome: 'waiting' }
  /** The data was replaced, and the API refused to finish: the ledgers are read-only copies. */
  | { outcome: 'not-moved' }
  /** The user cancelled: nothing was written. */
  | { outcome: 'cancelled' }
  /** Nothing was written. */
  | { outcome: 'failed'; reason: string };

/** What the old phone's side asks of its screen. */
export interface SendMoveSteps {
  /**
   * Asks the user for the six digits the new phone shows, and again after digits the new
   * phone's box did not open with (SHARING-377.1, SHARING-379.1). Undefined cancels.
   */
  askCode(): Promise<string | undefined>;
}

/** What became of sending a move (SHARING-341.2 to 344.2, SHARING-383.1, SHARING-384.1). */
export type SendMoveResult =
  /** The new phone said the move is done, and this phone has synced since (SHARING-383.1). */
  | { outcome: 'moved' }
  /** After the sync the phone is in no shared ledger. */
  | { outcome: 'not-in-a-group' }
  /** The user cancelled: nothing was sent but the phone's box public key. */
  | { outcome: 'cancelled' }
  | { outcome: 'failed'; reason: string };

function notImplemented(...unused: unknown[]): never {
  void unused;
  throw new Error('Not implemented yet: #276');
}

/**
 * The new phone's side of a move: opens a transfer, shows its pairing code and then its
 * digits, receives the bundle, and once `confirm` agrees replaces the local data and asks
 * the API to finish the transfer.
 */
export async function receiveMove(
  database: Database,
  steps: ReceiveMoveSteps,
): Promise<ReceiveMoveResult> {
  return notImplemented(database, steps);
}

/**
 * The old phone's side of a move to the phone whose pairing code this is: syncs, packs,
 * connects, and once the user's digits open the new phone's box approves the transfer
 * and sends the bundle.
 */
export async function sendMove(
  database: Database,
  pairing: string,
  steps: SendMoveSteps,
): Promise<SendMoveResult> {
  return notImplemented(database, pairing, steps);
}
