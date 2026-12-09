import type { Database, SqlExecutor } from '../storage';
import type { Repayment } from './repayments';

// What the repayment screens do to a stored repayment, for code that has no screen: the
// two-phone sync tests run these on each phone. Not built yet (#319).

const notBuilt = async (): Promise<never> => {
  throw new Error('Not implemented (#319)');
};

/** A group's repayment, in the trash or not. */
export interface GroupRepayment extends Repayment {
  trashed: boolean;
  /** Whether the phone marks it: its own change of the money was replaced (SYNC-424.1). */
  needsReview: boolean;
}

/** What Edit Repayment's form holds. */
export type RepaymentValues = Pick<
  Repayment,
  'date' | 'amountMinor' | 'currency' | 'payer' | 'receiver'
>;

/** Every repayment the group has stored, those in the trash too, in the order they were saved. */
export const readGroupRepayments: (
  database: SqlExecutor,
  spaceId: string,
) => Promise<GroupRepayment[]> = notBuilt;

/**
 * What Save in Edit Repayment does: stores `values` for the repayment `opened`, which is the
 * repayment as it was when the form opened (LEDGER-374.1, SYNC-422.1).
 */
export const changeRepayment: (
  database: Database,
  opened: Repayment,
  values: RepaymentValues,
) => Promise<void> = notBuilt;

/** What Delete on a repayment's details does (LEDGER-377.1, SYNC-423.1). */
export const trashRepayment: (database: Database, id: string) => Promise<void> =
  notBuilt;

/** What Undo and Restore do to a repayment in the trash (LEDGER-381.1, SYNC-423.1). */
export const restoreRepayment: (
  database: Database,
  id: string,
) => Promise<void> = notBuilt;
