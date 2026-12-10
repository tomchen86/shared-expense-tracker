import type { Database, SqlExecutor } from '../storage';
import {
  readRepayment,
  readStoredRepayments,
  setRepaymentTrashed,
  updateRepayment,
  type Repayment,
  type RepaymentValues,
} from './repayments';

// What the repayment screens do to a stored repayment, for code that has no screen: the
// two-phone sync tests run these on each phone.

/** A group's repayment, in the trash or not. */
export interface GroupRepayment extends Repayment {
  trashed: boolean;
  /** Whether the phone marks it: its own change of the money was replaced (SYNC-424.1). */
  needsReview: boolean;
}

export type { RepaymentValues };

/** Every repayment the group has stored, those in the trash too, in the order they were saved. */
export async function readGroupRepayments(
  database: SqlExecutor,
  spaceId: string,
): Promise<GroupRepayment[]> {
  const rows = await readStoredRepayments(database, spaceId);
  return rows.map((row) => ({
    id: row.id,
    spaceId: row.spaceId,
    date: row.date,
    amountMinor: row.amountMinor,
    currency: row.currency,
    payer: row.payer,
    receiver: row.receiver,
    trashed: row.trashOrder !== null,
    needsReview: row.yours !== undefined,
  }));
}

/**
 * What Save in Edit Repayment does: stores `values` for the repayment `opened`, which is the
 * repayment as it was when the form opened (LEDGER-374.1, SYNC-422.1). The form is taken as
 * opened now: a unit that changed is written on top of the stamp its record has for it now.
 */
export async function changeRepayment(
  database: Database,
  opened: Repayment,
  values: RepaymentValues,
): Promise<void> {
  const now = await readRepayment(database, opened.id);
  await updateRepayment(database, opened.id, values, {
    values: opened,
    units: now?.units,
  });
}

/** What Delete on a repayment's details does (LEDGER-377.1, SYNC-423.1). */
export async function trashRepayment(
  database: Database,
  id: string,
): Promise<void> {
  await setRepaymentTrashed(database, id, true);
}

/** What Undo and Restore do to a repayment in the trash (LEDGER-381.1, SYNC-423.1). */
export async function restoreRepayment(
  database: Database,
  id: string,
): Promise<void> {
  await setRepaymentTrashed(database, id, false);
}
