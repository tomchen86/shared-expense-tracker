import { groupAmounts } from '@shared-expense/domain';
import { useExpenseRead } from '../ledger/use-expenses';
import type { SqlExecutor } from '../storage';

export type GroupAmounts = ReturnType<typeof groupAmounts>;

/**
 * Each group's amounts (`groupAmounts`) from what its expenses out of the trash add up to, which
 * the phone's database sums (ADR-0053): per currency, the total and each participant's payments
 * and shares. Sums are read as text, since an integer above 2^53 would lose digits as a number.
 */
export async function readGroupAmounts(
  database: SqlExecutor,
  groups: readonly { id: string; members: readonly { id: string }[] }[],
): Promise<Map<string, GroupAmounts>> {
  const ids = JSON.stringify(groups.map(({ id }) => id));
  const sums = (table: string) =>
    `SELECT e.spaceId AS groupId, e.currency AS currency, a.participant AS participant,
       CAST(SUM(a.amountMinor) AS TEXT) AS amount
     FROM expenses AS e JOIN ${table} AS a ON a.expenseId = e.id
     WHERE e.spaceId IN (SELECT value FROM json_each(?)) AND e.trashOrder IS NULL
     GROUP BY e.spaceId, e.currency, a.participant`;
  type Sum = {
    groupId: string;
    currency: string;
    participant: string;
    amount: string;
  };
  // Queued together, so that no other read comes between them (ADR-0006).
  const [totals, paid, shares] = await Promise.all([
    database.all<{ groupId: string; currency: string; total: string }>(
      `SELECT e.spaceId AS groupId, e.currency AS currency, CAST(SUM(e.amountMinor) AS TEXT) AS total
       FROM expenses AS e
       WHERE e.spaceId IN (SELECT value FROM json_each(?)) AND e.trashOrder IS NULL
       GROUP BY e.spaceId, e.currency`,
      [ids],
    ),
    database.all<Sum>(sums('expense_payments'), [ids]),
    database.all<Sum>(sums('expense_shares'), [ids]),
  ]);
  const of = (rows: Sum[], groupId: string, currency: string) =>
    rows
      .filter((row) => row.groupId === groupId && row.currency === currency)
      .map(({ participant, amount }) => ({
        participant,
        amountMinor: BigInt(amount),
      }));
  return new Map(
    groups.map((group) => [
      group.id,
      groupAmounts(
        totals
          .filter(({ groupId }) => groupId === group.id)
          .map(({ currency, total }) => ({
            currency,
            total: BigInt(total),
            paid: of(paid, group.id, currency),
            shares: of(shares, group.id, currency),
          })),
        group,
      ),
    ]),
  );
}

/**
 * readGroupAmounts of `groups`, read again as useExpenseRead says and whenever the groups or their
 * members change; undefined until the groups are there and read. A group missing from the map
 * has not been read yet.
 */
export function useGroupAmounts(
  groups:
    readonly { id: string; members: readonly { id: string }[] }[] | undefined,
) {
  const key = JSON.stringify(
    groups?.map(({ id, members }) => [id, members.map((member) => member.id)]),
  );
  return useExpenseRead(
    `amounts:${key}`,
    // Read only while there are groups.
    (database) => readGroupAmounts(database, groups!),
    { enabled: groups !== undefined },
  ).data;
}
