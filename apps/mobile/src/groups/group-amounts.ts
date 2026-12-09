import { groupAmounts, type GroupCurrencySums } from '@shared-expense/domain';
import { useExpenseRead } from '../ledger/use-expenses';
import type { SqlExecutor } from '../storage';

export type GroupAmounts = ReturnType<typeof groupAmounts>;

type Group = { id: string; members: readonly { id: string }[] };

/**
 * What each of the groups' expenses and repayments out of the trash add up to (GROUPS-75.3), which the
 * phone's database sums (ADR-0053): per currency, the expenses' total, each participant's
 * payments and shares, and what each paid back and was paid back. Sums are read
 * as text, since an integer above 2^53 would lose digits as a number.
 */
export async function readGroupSums(
  database: SqlExecutor,
  groupIds: readonly string[],
): Promise<Map<string, GroupCurrencySums[]>> {
  const ids = JSON.stringify(groupIds);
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
  const repayments = (member: 'payer' | 'receiver') =>
    `SELECT spaceId AS groupId, currency, ${member} AS participant,
       CAST(SUM(amountMinor) AS TEXT) AS amount
     FROM repayments
     WHERE spaceId IN (SELECT value FROM json_each(?)) AND trashOrder IS NULL
     GROUP BY spaceId, currency, ${member}`;
  // Queued together, so that no other read comes between them (ADR-0006).
  const [totals, paid, shares, repaid, received] = await Promise.all([
    database.all<{ groupId: string; currency: string; total: string }>(
      // A currency that only a repayment uses has a total of 0 (GROUPS-71.3).
      `SELECT groupId, currency, CAST(SUM(amount) AS TEXT) AS total FROM (
         SELECT e.spaceId AS groupId, e.currency AS currency, e.amountMinor AS amount
         FROM expenses AS e
         WHERE e.spaceId IN (SELECT value FROM json_each(?1)) AND e.trashOrder IS NULL
         UNION ALL
         SELECT spaceId, currency, 0 FROM repayments
         WHERE spaceId IN (SELECT value FROM json_each(?1)) AND trashOrder IS NULL
       ) GROUP BY groupId, currency`,
      [ids],
    ),
    database.all<Sum>(sums('expense_payments'), [ids]),
    database.all<Sum>(sums('expense_shares'), [ids]),
    database.all<Sum>(repayments('payer'), [ids]),
    database.all<Sum>(repayments('receiver'), [ids]),
  ]);
  const of = (rows: Sum[], groupId: string, currency: string) =>
    rows
      .filter((row) => row.groupId === groupId && row.currency === currency)
      .map(({ participant, amount }) => ({
        participant,
        amountMinor: BigInt(amount),
      }));
  return new Map(
    groupIds.map((groupId) => [
      groupId,
      totals
        .filter((row) => row.groupId === groupId)
        .map(({ currency, total }) => ({
          currency,
          total: BigInt(total),
          paid: of(paid, groupId, currency),
          shares: of(shares, groupId, currency),
          repaid: of(repaid, groupId, currency),
          received: of(received, groupId, currency),
        })),
    ]),
  );
}

/** Each group's amounts (`groupAmounts`), from the sums of its expenses and its members. */
export async function readGroupAmounts(
  database: SqlExecutor,
  groups: readonly Group[],
): Promise<Map<string, GroupAmounts>> {
  const sums = await readGroupSums(
    database,
    groups.map(({ id }) => id),
  );
  return new Map(
    groups.map((group) => [group.id, groupAmounts(sums.get(group.id)!, group)]),
  );
}

/**
 * readGroupAmounts of `groups`: the sums are read as useExpenseRead says and whenever the groups
 * change, and each group's amounts are worked out from them with the members it has now, so that
 * a member added while a screen is open has a balance at once (SYNC-36.4). Undefined until the
 * groups are there and read; a group missing from the map has not been read yet.
 */
export function useGroupAmounts(groups: readonly Group[] | undefined) {
  const ids = groups?.map(({ id }) => id);
  const sums = useExpenseRead(
    `amounts:${JSON.stringify(ids)}`,
    // Read only while there are groups.
    (database) => readGroupSums(database, ids!),
    { enabled: ids !== undefined },
  ).data;
  if (!sums || !groups) return undefined;
  return new Map(
    groups
      .filter(({ id }) => sums.has(id))
      .map((group) => [group.id, groupAmounts(sums.get(group.id)!, group)]),
  );
}
