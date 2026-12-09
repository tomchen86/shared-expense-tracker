import type { SqlExecutor } from '../storage';

/** A repayment as the phone stores it: one member of a group pays another back (ADR-0058). */
export interface Repayment {
  id: string;
  /** The group the repayment belongs to. */
  spaceId: string;
  /** YYYY-MM-DD */
  date: string;
  amountMinor: number;
  currency: string;
  /** The member ID of who paid. */
  payer: string;
  /** The member ID of who received. */
  receiver: string;
}

/**
 * Every stored repayment, or those of the group `spaceId`. A stand-in until repayments are
 * stored (LEDGER-344.1): it reads nothing and returns none.
 */
export async function listRepayments(
  database: SqlExecutor,
  spaceId?: string,
): Promise<Repayment[]> {
  void database;
  void spaceId;
  return [];
}
