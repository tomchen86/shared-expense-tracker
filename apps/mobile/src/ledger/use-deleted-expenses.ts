import { countUnseenDeletions } from './deleted';
import {
  readExpenseViews,
  useExpenseRead,
  type ExpenseView,
} from './use-expenses';

/** How long an expense stays above Older after its last write (LEDGER-244.2). */
const OLDER_AFTER_MS = 2_592_000_000;

/** Whether Deleted Expenses lists `expense` under Older at the time `now` (LEDGER-244.2). */
export const isOlder = (expense: ExpenseView, now: number) =>
  expense.changedAt === null || now - expense.changedAt > OLDER_AFTER_MS;

/**
 * The group's expenses in the trash, the last one moved there first (LEDGER-241.1), and the
 * phone's clock when they were read, which Older is judged by (LEDGER-244.2): undefined until
 * read, then read again as useExpenseRead does.
 */
export function useDeletedExpenses(groupId: string) {
  return useExpenseRead(`deleted:${groupId}`, async (database, identity) => {
    const { expenses } = await readExpenseViews(database, identity, {
      where: 'WHERE e.spaceId = ?1 AND e.trashOrder IS NOT NULL',
      parameters: [groupId],
      orderBy: 'e.trashOrder DESC, e.date DESC, e.rowid DESC',
    });
    return { expenses, now: Date.now() };
  }).data;
}

/** The number Deleted Expenses' row shows on the group's screen (GROUPS-175.2): undefined until read. */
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
