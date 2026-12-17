import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useIsFocused } from 'expo-router/react-navigation';
import type { SyncMoney, SyncSplit } from '@shared-expense/domain';
import { listCategories, type Category } from '../categories';
import { displayName } from '../categories/display';
import type { Translate } from '../ui/i18n';
import { listGroups, type Group, type GroupMember } from '../groups';
import {
  useLocalDatabase,
  useLocalIdentity,
  type LocalIdentity,
} from '../shell';
import type { Database, SqlExecutor } from '../storage';
import { readDuplicateTargets } from '../sync/duplicates';
import { categoryEmoji } from '../ui/category-emoji';
import {
  listExpensesForCards,
  subscribeToExpenses,
  type CardSelection,
  type Expense,
} from './expenses';
import { participation } from './list-filter';
import { readRepayment } from './repayments';
import type { ExpenseSplit } from './split';

export type GroupWithFormerMembers = Group & { formerMembers: GroupMember[] };

export interface ExpenseView extends Expense {
  addedOrder: number;
  changedAt: number | null;
  unsent: boolean;
  /** The money the user entered, while the expense needs review (LEDGER-151.1). */
  yours?: SyncMoney;
  /** The split the money such an expense holds now carries, if any (LEDGER-152.5). */
  held?: SyncSplit;
  /** The member whose phone wrote the money such an expense holds now, if its group has one (LEDGER-414.1). */
  changedBy?: GroupMember;
  /** The way the expense has, on the screens that read it: the details (LEDGER-66.6). */
  split?: ExpenseSplit;
  /** The earlier expense shown in the possible duplicate block, while this one is marked. */
  duplicateOf?: string;
  /** The assignment as stored, even after the category used for display changes. */
  categorySnapshot: Expense['category'];
  category: Expense['category'] &
    Partial<Pick<Category, 'isArchived' | 'isUncategorized' | 'nameTemplate'>>;
  /** The emoji of the category as it is now (LEDGER-33.5, CATEGORIES-64.1). */
  categoryEmoji: string;
  group?: Group;
  members: GroupMember[];
  paidByMe: boolean;
  yourPaid: number;
  yourShare: number;
  involved: boolean;
}

/** The archived suffix belongs on the card and details, never in the
 * saved category snapshot or the words searched on a card. */
export function expenseCategory({ category }: ExpenseView, t: Translate) {
  const name = displayName(category, t);
  return category.isArchived ? t('categories.archivedName', { name }) : name;
}

/** What turns stored expenses into cards: the categories, the groups and the possible duplicates. */
export interface ExpenseContext {
  categories: Category[];
  groups: GroupWithFormerMembers[];
  /** The earlier expense of each expense marked as a possible duplicate. */
  duplicates: Map<string, string>;
}

export async function readExpenseContext(
  database: SqlExecutor,
): Promise<ExpenseContext> {
  // Every statement is queued at once, so that no other read comes between them (ADR-0006).
  const [duplicates, categories, groups, former] = await Promise.all([
    readDuplicateTargets(database),
    listCategories(database),
    listGroups(database),
    database.all<GroupMember & { groupId: string }>(
      `SELECT id, userId, name, groupId FROM group_members
       WHERE removed = 1 ORDER BY position DESC`,
    ),
  ]);
  return {
    categories,
    groups: groups.map((group) => ({
      ...group,
      // As listFormerMembers lists them.
      formerMembers: former
        .filter(({ groupId }) => groupId === group.id)
        .map(({ id, userId, name }) => ({ id, userId, name })),
    })),
    duplicates,
  };
}

/** The cards of the expenses `selection` picks, in its order. */
export async function readExpenseViews(
  database: SqlExecutor,
  identity: LocalIdentity,
  selection: CardSelection,
): Promise<{ expenses: ExpenseView[]; context: ExpenseContext }> {
  const [rows, context] = await Promise.all([
    listExpensesForCards(database, selection),
    readExpenseContext(database),
  ]);
  return { expenses: expenseViews(rows, context, identity), context };
}

/** Each stored expense as its card shows it. */
export function expenseViews(
  rows: Awaited<ReturnType<typeof listExpensesForCards>>,
  { categories, groups, duplicates }: ExpenseContext,
  { personalSpaceId, personalParticipantId, userId }: LocalIdentity,
): ExpenseView[] {
  const current = new Map(categories.map((item) => [item.id, item]));
  return rows.map((expense) => {
    const category = current.get(expense.category.id);
    // The category as it is now, or as the expense stored it when it is gone.
    const cardCategory = { ...expense.category, ...category };
    const group = groups.find((item) => item.id === expense.spaceId);
    const members = group ? [...group.members, ...group.formerMembers] : [];
    const own = new Set([
      personalParticipantId,
      ...members
        .filter((member) => member.userId === userId)
        .map((member) => member.id),
    ]);
    return {
      ...expense,
      // A read-only copy's expenses carry no mark (SYNC-302.1).
      ...(group?.readOnlyCopy && { yours: undefined }),
      duplicateOf: duplicates.get(expense.id),
      categorySnapshot: expense.category,
      category: cardCategory,
      categoryEmoji: categoryEmoji(cardCategory),
      group,
      members,
      ...participation(expense, personalSpaceId, own),
    };
  });
}

/** One array, so that a read that brings no placed expense still brings a new one. */
const NONE: readonly string[] = [];

/**
 * What `read` reads from the local data: undefined until the first read, then read again when
 * the screen comes back into focus, when the expenses change, also while another screen covers
 * this one (after the screen in sight), and whenever `key` changes. A later read wins over one started before it. With
 * each read, `placed`: the IDs of the expenses the user added in New Expense or put back from the
 * trash on this phone since the read before (LEDGER-117.2); `read` gets them too. Every read brings
 * a new array. `key` is the one the data was read for. While `enabled` is false nothing is read,
 * and the last read stays.
 */
export function useExpenseRead<T>(
  key: string,
  read: (
    database: Database,
    identity: LocalIdentity,
    placed: readonly string[],
  ) => Promise<T>,
  { throwOnError = true, enabled = true } = {},
) {
  const database = useLocalDatabase();
  const identity = useLocalIdentity();
  const { personalSpaceId, personalParticipantId, userId } = identity;
  const focused = useIsFocused();
  const [state, setState] = useState<{
    data: T;
    key: string;
    placed: readonly string[];
  }>();
  const [error, setError] = useState<unknown>();
  // Kept through the reads that a later one starts over, until one read is shown.
  const waiting = useRef<string[]>([]);
  const latest = useRef({ read, identity, focused });
  useLayoutEffect(() => {
    latest.current = { read, identity, focused };
  });
  const readAgain = useRef<() => void>(undefined);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let version = 0;
    function refresh(_leftTrash?: ReadonlySet<string>, placedId?: string) {
      if (placedId !== undefined) waiting.current.push(placedId);
      const request = ++version;
      const isCurrent = () => active && request === version;
      const placed = waiting.current;
      void latest.current.read(database, latest.current.identity, placed).then(
        (data) => {
          if (!isCurrent()) return;
          setError(undefined);
          waiting.current = [];
          setState({ data, key, placed });
        },
        (failure: unknown) => {
          if (!isCurrent()) return;
          setState(undefined);
          setError(failure);
        },
      );
    }
    readAgain.current = () => refresh();
    // A screen that another one covers queues its read after those of the screen in sight,
    // since the database reads one at a time (ADR-0006).
    const unsubscribe = subscribeToExpenses(database, (leftTrash, placed) => {
      if (latest.current.focused) refresh(leftTrash, placed);
      else void Promise.resolve().then(() => refresh(leftTrash, placed));
    });
    refresh();
    return () => {
      active = false;
      readAgain.current = undefined;
      unsubscribe();
    };
  }, [database, personalSpaceId, personalParticipantId, userId, key, enabled]);

  // Read again when the screen comes back into focus, and not when another screen covers it:
  // every read renders the screen again, and under a sheet that opens, the sheet's own
  // scrolling waited for those renders.
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (focused && !wasFocused.current) readAgain.current?.();
    wasFocused.current = focused;
  }, [focused]);

  if (error && throwOnError) throw error;
  return { data: state?.data, key: state?.key, placed: state?.placed ?? NONE };
}

/**
 * Every expense out of the trash, with the categories and groups they were read with and
 * `placed` (useExpenseRead).
 */
export function useReadExpenses() {
  const { data, placed } = useExpenseRead('expenses', (database, identity) =>
    readExpenseViews(database, identity, {
      where: 'WHERE e.trashOrder IS NULL',
      parameters: [],
    }),
  );
  return {
    expenses: data?.expenses,
    categories: data?.context.categories ?? [],
    groups: data?.context.groups ?? [],
    placed,
  };
}

/**
 * Where a details screen finds its expense: out of the trash, among the personal expenses
 * in the trash (Trash, LEDGER-78.5), or among the group expenses there (Deleted Expenses,
 * LEDGER-242.2).
 */
export type ExpensePlace = 'out' | 'trash' | 'deleted';

const PLACES: Record<
  ExpensePlace,
  (personalSpaceId: string) => { where: string; parameters: string[] }
> = {
  out: () => ({ where: 'e.trashOrder IS NULL', parameters: [] }),
  trash: (personalSpaceId) => ({
    where: 'e.trashOrder IS NOT NULL AND e.spaceId = ?3',
    parameters: [personalSpaceId],
  }),
  deleted: (personalSpaceId) => ({
    where: 'e.trashOrder IS NOT NULL AND e.spaceId <> ?3',
    parameters: [personalSpaceId],
  }),
};

/**
 * The expense `id`, if it is in `place`, and the earlier expense its possible duplicate block
 * shows, if any, when that one is there too: undefined until loaded.
 */
export function useExpenseAndDuplicate(id: string, place: ExpensePlace) {
  return useExpenseRead(
    `expense:${id}:${place}`,
    async (database, identity) => {
      const context = await readExpenseContext(database);
      const ids = [id, context.duplicates.get(id) ?? id];
      const { where, parameters } = PLACES[place](identity.personalSpaceId);
      const rows = await listExpensesForCards(database, {
        where: `WHERE e.id IN (?1, ?2) AND ${where}`,
        parameters: [...ids, ...parameters],
        split: true,
      });
      return expenseViews(rows, context, identity);
    },
  ).data;
}

/**
 * The repayment `id` as its details show it, in the trash or out of it: undefined until read,
 * null when this phone has none.
 */
export function useRepayment(id: string) {
  return useExpenseRead(
    `repayment:${id}`,
    async (database) => (await readRepayment(database, id)) ?? null,
  ).data;
}
