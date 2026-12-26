import { useEffect, useReducer, useRef } from 'react';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { useLocale } from '../ui/i18n/provider';
import {
  listPage,
  readListDates,
  readListCount,
  readListOptions,
  readListSummary,
  readListTexts,
  readTextsOutsideList,
  type ListSelection,
} from './expense-list';
import { hasFilter } from './list-filter';
import type { ListOrder } from './list-order';
import { matchesByGroup, matchingExpenses } from './list-search';
import {
  readPayments,
  readPendingPayments,
  type DatedPayment,
  type PendingPayment,
} from './pending-payments';
import { subscribeToRecordedPayments } from './recorded-payments';
import { readRepaymentRows, withRows } from './repayments';
import { listExpensesForCards } from './expenses';
import { defaultCurrency } from './use-expense-form';
import {
  expenseViews,
  readExpenseContext,
  readExpenseViews,
  useExpenseRead,
} from './use-expenses';

/** How many cards a list reads at first, and how many more each time its end comes near. */
export const PAGE = 100;

/**
 * The first `limit` cards a list shows, read for them alone (ADR-0053): those of its period, or
 * while `query` searches, the ones that match it on any date (LEDGER-125.3), with how many match.
 * Also the dates of the expenses placed since the read before that the list can show
 * (LEDGER-117.2), and the repayments a group's list shows among the cards, read in the same
 * moment as they are (LEDGER-350.3). The cards stay until the next read is in.
 */
export function useListCards(
  selection: ListSelection,
  order: ListOrder,
  query: string,
  limit: number,
) {
  const locale = useLocale();
  return useExpenseRead(
    JSON.stringify([
      'cards',
      selection,
      order,
      query,
      limit,
      query ? locale : null,
    ]),
    async (database, identity, placed) => {
      // Queued together, so that no other read comes between them (ADR-0006).
      const [dates, repayments, page] = await Promise.all([
        placed.length === 0
          ? []
          : readListDates(database, identity, selection.groupId, placed),
        // Only a group's list shows them, and only with no search and no filter (LEDGER-351.1).
        selection.groupId === undefined || query || hasFilter(selection.filter)
          ? []
          : readRepaymentRows(database, selection.groupId, selection.dates),
        query
          ? undefined
          : readExpenseViews(
              database,
              identity,
              listPage(identity, selection, order, limit),
            ),
      ]);
      const placedDates = new Map(dates.map(({ id, date }) => [id, date]));
      if (page) {
        return {
          selection,
          query,
          cards: page.expenses,
          matches: undefined,
          groupMatches: [],
          context: page.context,
          placedDates,
          repayments,
          order,
          // Whether these are all the cards there are; unknown when they fill the page.
          complete: page.expenses.length < limit,
        };
      }
      const [texts, outside] = await Promise.all([
        readListTexts(database, identity, selection, order),
        selection.groupId === undefined
          ? readTextsOutsideList(database, identity)
          : [],
      ]);
      const ids = matchingExpenses(texts, query, locale).map(({ id }) => id);
      const shown = ids.slice(0, limit);
      const { expenses, context } = await readExpenseViews(database, identity, {
        where: 'WHERE e.id IN (SELECT value FROM json_each(?1))',
        parameters: [JSON.stringify(shown)],
      });
      const at = new Map(shown.map((id, index) => [id, index]));
      return {
        selection,
        query,
        cards: expenses.sort((a, b) => at.get(a.id)! - at.get(b.id)!),
        matches: ids.length,
        groupMatches: matchesByGroup(outside, query, locale),
        context,
        placedDates,
        repayments,
        order,
        complete: true,
      };
    },
  );
}

/** One array, so that a list without payments is given the same one each time. */
const NO_PAYMENTS: readonly PendingPayment[] = [];

/**
 * The pending payments of any date, for the expense list (LEDGER-716.2): none until they have been
 * read. With `enabled` once the cards are there, the first read comes after theirs, since the
 * database reads one at a time (ADR-0006). A list that is never `enabled` does not hear of new
 * payments.
 */
export function usePendingPayments(enabled: boolean) {
  const database = useLocalDatabase();
  const identity = useLocalIdentity();
  const [changes, changed] = useReducer((count: number) => count + 1, 0);
  useEffect(
    () =>
      enabled ? subscribeToRecordedPayments(database, changed) : undefined,
    [database, enabled],
  );
  const region = defaultCurrency();
  const key = JSON.stringify(['pending', changes, region]);
  // The texts are read into payments once for each change of them, not of the ledger. When they
  // cannot be read again, those read last stay, and the next read tries again (LEDGER-728.2).
  const payments = useRef<{ key?: string; read: DatedPayment[] }>({ read: [] });
  // Undefined without any, as before the first read: that one then draws nothing either.
  const last = useRef<PendingPayment[]>(undefined);
  const { data } = useExpenseRead(
    key,
    async (database, identity) => {
      if (payments.current.key !== key)
        await readPayments(database, region).then(
          (read) => {
            payments.current = { key, read };
          },
          () => undefined,
        );
      try {
        const read = await readPendingPayments(
          database,
          identity,
          payments.current.read,
        );
        const next = read.length > 0 ? read : undefined;
        if (JSON.stringify(next) !== JSON.stringify(last.current))
          last.current = next;
      } catch {
        // The list says nothing of it.
      }
      return last.current;
    },
    { enabled },
  );
  return {
    pending: data ?? NO_PAYMENTS,
    /**
     * Whether the payment of a row that is tapped is pending now: the list may still show one that
     * has just gone (SHELL-64.1). Also when that cannot be read: the form then opens without it
     * (LEDGER-736.1).
     */
    isPending: ({ id }: PendingPayment): Promise<boolean> =>
      readPendingPayments(database, identity, payments.current.read).then(
        (read) =>
          read.some(({ notificationIds }) => notificationIds.includes(id)),
        () => true,
      ),
  };
}

/**
 * The count and totals of a list's period, and what it says when the period shows nothing:
 * undefined until they are read for this period and filter, since those of another say nothing
 * about this one (LEDGER-43.3).
 */
export function useListSummary(selection: ListSelection) {
  const key = JSON.stringify(['summary', selection]);
  const read = useExpenseRead(key, (database, identity) =>
    selection.groupId === undefined &&
    !selection.dates &&
    !hasFilter(selection.filter)
      ? readListCount(database, identity)
      : readListSummary(database, identity, selection),
  );
  return read.key === key ? read.data : undefined;
}

/**
 * What a list's filter offers (LEDGER-130.2), read only while it is `needed`, since it looks at
 * every expense the list can show; afterwards the last options read stay.
 */
export function useListOptions(groupId: string | undefined, needed: boolean) {
  return useExpenseRead(
    JSON.stringify(['options', groupId]),
    (database, identity) => readListOptions(database, identity, groupId),
    { enabled: needed },
  ).data;
}

/**
 * The cards of a group's expenses that may need review (GROUPS-107.3), in the order of LEDGER-28.1:
 * those with a money change of this phone's that an event overrode, and those marked as a possible
 * duplicate. Whether one needs review is on its card: `yours` or `duplicateOf`.
 */
export function useGroupReview(groupId: string) {
  return useExpenseRead(
    JSON.stringify(['review', groupId]),
    async (database, identity) => {
      const context = await readExpenseContext(database);
      const rows = await listExpensesForCards(database, {
        where: `WHERE e.spaceId = ?1 AND e.trashOrder IS NULL AND (
          e.id IN (SELECT expenseId FROM sync_own_money WHERE overridden = 1)
          OR e.id IN (SELECT value FROM json_each(?2)))`,
        parameters: [groupId, JSON.stringify([...context.duplicates.keys()])],
      });
      return expenseViews(rows, context, identity);
    },
  ).data;
}

/**
 * The group's repayments that need review (GROUPS-197.1), whatever its list shows of them, in
 * the order Newest First lists them (LEDGER-350.3): undefined until read. A read-only copy has
 * none (SYNC-424.2).
 */
export function useRepaymentsToReview(groupId: string) {
  return useExpenseRead(
    JSON.stringify(['repayments-to-review', groupId]),
    async (database) =>
      withRows(
        [],
        (await readRepaymentRows(database, groupId, undefined)).filter(
          (repayment) => repayment.yours,
        ),
        'newest',
        true,
      ),
  ).data;
}
