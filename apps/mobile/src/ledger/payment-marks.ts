import type { SqlExecutor } from '../storage';

// What became of the recorded payments: which the user dismissed, and which expense entered which.
// Only this phone keeps it, and nothing of it is sent (SYNC-578.1). A mark is on the recorded
// payments that a payment had then, so that one which joins it later is off the list with it.

const LISTED = '(SELECT value FROM json_each(?1))';

/**
 * The IDs of the recorded payments that are off the expense list for what became of them: those
 * dismissed (LEDGER-741.1), and those entered by an expense that is stored and not in the trash
 * (LEDGER-739.1) or that left the phone with a group's copy (LEDGER-740.1).
 */
export async function readSettledPayments(
  executor: SqlExecutor,
): Promise<ReadonlySet<string>> {
  const rows = await executor.all<{ id: string }>(
    `SELECT recordedPaymentId AS id FROM dismissed_payments
     UNION
     SELECT entered.recordedPaymentId FROM entered_payments AS entered
       LEFT JOIN expenses AS e ON e.id = entered.expenseId
     WHERE iif(e.id IS NULL, entered.leftWithGroup IS NOT NULL, e.trashOrder IS NULL)`,
  );
  return new Set(rows.map(({ id }) => id));
}

/**
 * Dismisses the payment of the recorded payments `ids`; whether it was not dismissed before, so
 * that its Undo takes back this dismissal and no other (LEDGER-745.1). One statement, which
 * is kept whole or not at all (LEDGER-746.1).
 */
export async function markDismissed(
  executor: SqlExecutor,
  ids: readonly string[],
): Promise<boolean> {
  const { changes } = await executor.run(
    `INSERT INTO dismissed_payments (recordedPaymentId)
     SELECT id FROM recorded_payments WHERE id IN ${LISTED} AND NOT EXISTS (
       SELECT 1 FROM dismissed_payments WHERE recordedPaymentId IN ${LISTED})`,
    [JSON.stringify(ids)],
  );
  return changes > 0;
}

/** Takes the dismissal of the recorded payments `ids` back. */
export async function unmarkDismissed(
  executor: SqlExecutor,
  ids: readonly string[],
): Promise<void> {
  await executor.run(
    `DELETE FROM dismissed_payments WHERE recordedPaymentId IN ${LISTED}`,
    [JSON.stringify(ids)],
  );
}

/** Keeps that the expense entered the payment of the recorded payments `ids` (LEDGER-738.1). */
export async function markEntered(
  executor: SqlExecutor,
  ids: readonly string[],
  expenseId: string,
): Promise<void> {
  await executor.run(
    `INSERT INTO entered_payments (recordedPaymentId, expenseId)
     SELECT id, ?2 FROM recorded_payments WHERE id IN ${LISTED}`,
    [JSON.stringify(ids), expenseId],
  );
}

/**
 * Before the group's copy goes from this phone: what its expenses entered stays entered without
 * them, but for the expenses in the trash (LEDGER-740.1).
 */
export async function keepEnteredWithoutGroup(
  executor: SqlExecutor,
  groupId: string,
): Promise<void> {
  await executor.run(
    `UPDATE entered_payments SET leftWithGroup = ?1 WHERE expenseId IN (
       SELECT id FROM expenses WHERE spaceId = ?1 AND trashOrder IS NULL)`,
    [groupId],
  );
}

/** Once the phone is in the group again, its expenses decide again (LEDGER-740.1). */
export async function letGroupDecide(
  executor: SqlExecutor,
  groupId: string,
): Promise<void> {
  await executor.run(
    'UPDATE entered_payments SET leftWithGroup = NULL WHERE leftWithGroup = ?',
    [groupId],
  );
}
