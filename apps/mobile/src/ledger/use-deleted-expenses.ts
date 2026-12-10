import { countUnseenDeletions } from './deleted';
import { readDeletedRepayments, type RepaymentRow } from './repayments';
import {
  readExpenseViews,
  useExpenseRead,
  type ExpenseView,
} from './use-expenses';

/** How long an expense or a repayment stays above Older after its last write (LEDGER-244.3). */
const OLDER_AFTER_MS = 2_592_000_000;

/** Whether Deleted Expenses lists `item` under Older at the time `now` (LEDGER-244.3). */
export const isOlder = (item: { changedAt: number | null }, now: number) =>
  item.changedAt === null || now - item.changedAt > OLDER_AFTER_MS;

/**
 * The group's expenses and repayments in the trash, the last one moved there first
 * (LEDGER-241.2, LEDGER-379.1), and the phone's clock when they were read, which Older is
 * judged by (LEDGER-244.3): undefined until read, then read again as useExpenseRead does.
 */
export function useDeletedExpenses(groupId: string) {
  return useExpenseRead(`deleted:${groupId}`, async (database, identity) => {
    // Queued together, so that no other read comes between them (ADR-0006).
    const [{ expenses }, repayments] = await Promise.all([
      readExpenseViews(database, identity, {
        where: 'WHERE e.spaceId = ?1 AND e.trashOrder IS NOT NULL',
        parameters: [groupId],
        orderBy: 'e.trashOrder DESC, e.date DESC, e.rowid DESC',
      }),
      readDeletedRepayments(database, groupId),
    ]);
    // The expenses keep their order; each repayment goes where its place in the trash puts it.
    const items: (ExpenseView | RepaymentRow)[] = [...expenses, ...repayments];
    items.sort((a, b) => b.trashOrder! - a.trashOrder!);
    return { expenses, items, now: Date.now() };
  }).data;
}

/** The number Deleted Expenses' row shows on the group's screen (GROUPS-175.3): undefined until read. */
export function useUnseenDeletions(groupId: string) {
  return useExpenseRead(
    `unseen-deletions:${groupId}`,
    (database) => countUnseenDeletions(database, groupId),
    { throwOnError: false },
  ).data;
}

/** The personal expenses in the trash, the last one moved there first (LEDGER-77.4): undefined until read. */
export function usePersonalTrash(options: { throwOnError?: boolean } = {}) {
  return useExpenseRead(
    'personal-trash',
    async (database, identity) =>
      (
        await readExpenseViews(database, identity, {
          where: 'WHERE e.spaceId = ?1 AND e.trashOrder IS NOT NULL',
          parameters: [identity.personalSpaceId],
          orderBy: 'e.trashOrder DESC, e.date DESC, e.rowid DESC',
        })
      ).expenses,
    options,
  ).data;
}

/** How many personal expenses are in the trash (LEDGER-76.2): undefined until counted. */
export function usePersonalTrashCount() {
  return useExpenseRead(
    'personal-trash-count',
    async (database, identity) => {
      const [row] = await database.all<{ count: number }>(
        'SELECT COUNT(*) AS count FROM expenses WHERE spaceId = ? AND trashOrder IS NOT NULL',
        [identity.personalSpaceId],
      );
      return row.count;
    },
    { throwOnError: false },
  ).data;
}
