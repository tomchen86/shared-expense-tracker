import {
  categoryNameKey,
  isStamp,
  sameSyncUnitValue,
  storeMerchant,
  storeNameKey,
  type Merchant,
  type Share,
  type SyncMoney,
  type SyncRecord,
  type SyncSplit,
  type SyncStamp,
  type SyncStore,
  type SyncUnits,
} from '@shared-expense/domain';
import {
  createUuid,
  type Database,
  type SqlExecutor,
  type SqlValue,
} from '../storage';
import type { LocalIdentity } from '../shell';
import { apiUrl } from '../sharing/api-address';
import { moneyToReview } from '../sync/own-money';
import { moneyWriter, moneyWriterSql } from '../sync/roster';
import {
  ReadOnlyCopyError,
  changedUnits,
  expenseSyncValues,
  moneyWithSplit,
  moneyWithoutSplit,
  storedExpenseUnits,
  readSyncRecord,
  readUnsentRecords,
  sharedGroup,
  writeLocalChange,
  type SharedGroup,
  type UnitBaseline,
} from '../sync/records';
import { storedJson } from '../sync/stored-json';
import { forgetSeenDeletion } from './deleted';
import { revealPlacedExpense } from './list-filter-storage';
import { RECENTLY_EDITED } from './list-order';
import { paysInFull } from './payer-amounts';
import { markEntered } from './payment-marks';
import {
  PERSONAL_ITEM_COLUMNS,
  storedPersonalItems,
  writePersonalItems,
  type PersonalItemColumns,
  type PersonalItems,
} from './personal-items';
import {
  SPLIT_COLUMNS,
  deleteSplit,
  expenseSplit,
  heldMoney,
  sameShares,
  splitShares,
  storedSplit,
  syncSplit,
  wayBy,
  writeSplit,
  type ExpenseSplit,
  type SplitBy,
  type SplitColumns,
} from './split';

/** Where an expense was made (LEDGER-252.3): a name, which may have an address and a location. */
export interface Store {
  name: string;
  address: string | null;
  /** Both, in degrees, or neither. */
  latitude: number | null;
  longitude: number | null;
  /** Left out when the store has no short address (LEDGER-483.1). */
  shortAddress?: string;
}

/** A store of which only the name is known. */
export const namedStore = (name: string): Store => ({
  name,
  address: null,
  latitude: null,
  longitude: null,
});

/** The columns of an expense's row that hold its store, all of them null when it has none. */
export interface StoreColumns {
  storeName: string | null;
  storeAddress: string | null;
  storeLatitude: number | null;
  storeLongitude: number | null;
  storeShortAddress: string | null;
}

/** The store those columns hold, or undefined when they hold none. */
export const storedStore = (row: StoreColumns): Store | undefined =>
  row.storeName === null
    ? undefined
    : {
        name: row.storeName,
        address: row.storeAddress,
        latitude: row.storeLatitude,
        longitude: row.storeLongitude,
        ...(row.storeShortAddress !== null && {
          shortAddress: row.storeShortAddress,
        }),
      };

/**
 * The value of an expense's store unit (SYNC-22.4): only the four fields, and the short
 * address when the store has one (SYNC-543.1), or null.
 */
export const syncStore = (store?: Store | null): SyncStore =>
  store
    ? {
        name: store.name,
        address: store.address,
        latitude: store.latitude,
        longitude: store.longitude,
        ...(store.shortAddress !== undefined && {
          shortAddress: store.shortAddress,
        }),
      }
    : null;

/** Writes the expense's store, or no store, with any `more` assignments of its row. */
export async function writeStore(
  transaction: SqlExecutor,
  id: string,
  store: Store | null,
  more?: string,
) {
  const value = syncStore(store);
  await transaction.run(
    `UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ?,
     storeShortAddress = ? ${more ? `, ${more}` : ''} WHERE id = ?`,
    [
      value?.name ?? null,
      value?.address ?? null,
      value?.latitude ?? null,
      value?.longitude ?? null,
      value?.shortAddress ?? null,
      id,
    ],
  );
}

/**
 * The stamp the app that did not sync stores kept for the expense's store, or undefined
 * when it kept none or what it kept is no stamp (SYNC-411.4).
 */
export function keptStoreStamp(text: string | null): SyncStamp | undefined {
  if (text === null) return undefined;
  try {
    const stamp: unknown = JSON.parse(text);
    return isStamp(stamp) ? stamp : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether the two are one store, or neither is a store (LEDGER-261.1): a short address, or
 * having none, makes no other store (LEDGER-486.1).
 */
export const sameStore = (one?: Store, other?: Store) =>
  one?.name === other?.name &&
  one?.address === other?.address &&
  one?.latitude === other?.latitude &&
  one?.longitude === other?.longitude;

/** An expense as the phone stores it (LEDGER-27.2). */
export interface Expense {
  id: string;
  title: string;
  amountMinor: number;
  currency: string;
  /** YYYY-MM-DD */
  date: string;
  /** A shared expense keeps the name and color from when it was assigned this category. */
  category: { id: string; name: string; color: string };
  /** Left out when the expense has no note. */
  note?: string;
  /** The personal space or the group the expense belongs to. */
  spaceId: string;
  /** Each payment's participant is a participant id. */
  payments: Share<string>[];
  /** Each share's participant is a participant id. */
  shares: Share<string>[];
  /** Present only in the trash; larger values were moved in later. */
  trashOrder?: number;
  /** Left out when the expense has no store. */
  store?: Store;
}

interface ExpenseRow
  extends
    Omit<
      Expense,
      'category' | 'note' | 'payments' | 'shares' | 'trashOrder' | 'store'
    >,
    StoreColumns {
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  note: string | null;
  payments: string;
  shares: string;
  trashOrder: number | null;
  addedOrder: number;
  changedAt: number | null;
  /** This phone's own money change of the expense, once an event has overridden it. */
  overriddenMoney: string | null;
  /** The record of such an expense as stored: the split its money unit carries, and whose phone wrote it. */
  heldRecord: string | null;
  /** What moneyWriter reads of such an expense's group, as moneyWriterSql gives it. */
  moneyWriters: string | null;
}

/** The units an expense's sync record holds, each with its stamp. */
export type ExpenseUnits = Extract<SyncRecord, { type: 'expense' }>['units'];

export async function categoryExpenseCounts(
  database: SqlExecutor,
): Promise<Map<string, number>> {
  const rows = await database.all<{ categoryId: string; count: number }>(
    'SELECT categoryId, COUNT(*) AS count FROM expenses GROUP BY categoryId',
  );
  return new Map(rows.map(({ categoryId, count }) => [categoryId, count]));
}

export async function moveExpensesToCategory(
  transaction: SqlExecutor,
  sourceId: string,
  target: Expense['category'] & { spaceId: string },
  group: SharedGroup | undefined,
  eventMs?: number | null,
): Promise<void> {
  const { id, name, color, spaceId } = target;
  const expenses = await transaction.all<{ id: string }>(
    'SELECT id FROM expenses WHERE categoryId = ? AND spaceId = ? ORDER BY rowid',
    [sourceId, spaceId],
  );
  if (group) {
    const category = { id, name, color };
    for (const expense of expenses)
      await writeLocalChange(transaction, group, 'expense', expense.id, {
        category,
      });
  }
  await transaction.run(
    'UPDATE expenses SET categoryId = ?, categoryName = ?, categoryColor = ? WHERE categoryId = ? AND spaceId = ?',
    [id, name, color, sourceId, spaceId],
  );
  await recordExpenseChanges(
    transaction,
    expenses.map((expense) => expense.id),
    eventMs,
  );
}

/** Stamp one write, including a whole category move. A refusal (null) preserves the last change time. */
export async function recordExpenseChanges(
  transaction: SqlExecutor,
  ids: readonly string[],
  eventMs?: number | null,
) {
  if (ids.length === 0 || eventMs === null) return;
  await transaction.run(
    `INSERT INTO expense_changes (expenseId, changedAt)
     SELECT value, ? FROM json_each(?) WHERE true
     ON CONFLICT (expenseId) DO UPDATE SET changedAt = excluded.changedAt
     WHERE ? IS NULL OR excluded.changedAt > changedAt`,
    [eventMs ?? Date.now(), JSON.stringify(ids), eventMs ?? null],
  );
}

/** Whether the local data holds any expense: anybody's, of any date, in the trash too (LEDGER-770.1). */
export async function hasExpenses(database: SqlExecutor): Promise<boolean> {
  const [{ found }] = await database.all<{ found: number }>(
    'SELECT EXISTS (SELECT 1 FROM expenses) AS found',
  );
  return found === 1;
}

/** Stored expenses in the order of LEDGER-28.1, optionally limited to one space. */
export async function listExpenses(
  database: SqlExecutor,
  spaceId?: string,
): Promise<Expense[]> {
  const rows =
    spaceId === undefined
      ? await readExpenseRows(database, '', [])
      : await readExpenseRows(database, 'WHERE e.spaceId = ?', [spaceId]);
  return rows.map(expenseOf);
}

/** One expense with its stored category and allocations. */
export async function readExpense(
  database: SqlExecutor,
  id: string,
): Promise<Expense | undefined> {
  const [row] = await readExpenseRows(database, 'WHERE e.id = ?', [id]);
  return row && expenseOf(row);
}

/**
 * The expense as Edit Expense opens with it, the way it has (LEDGER-287.5) and, for a shared
 * ledger's expense, the units its record holds then. One statement reads them all, so no
 * event is applied between them: a save bases on these stamps and compares with this way
 * (SYNC-23.6). With them, what a personal expense keeps of its receipt (LEDGER-636.1).
 */
export async function readExpenseToEdit(
  database: SqlExecutor,
  id: string,
): Promise<
  | {
      expense: Expense;
      units?: ExpenseUnits;
      split?: ExpenseSplit;
      personalItems: PersonalItems;
    }
  | undefined
> {
  const [row] = await readExpenseRows<
    { record: string | null } & SplitColumns & PersonalItemColumns
  >(
    database,
    'WHERE e.id = ?',
    [id],
    `(SELECT record FROM sync_records
      WHERE groupId = e.spaceId AND type = 'expense' AND id = e.id) AS record,
     ${SPLIT_COLUMNS} ${PERSONAL_ITEM_COLUMNS}`,
  );
  if (!row) return undefined;
  const record =
    row.record === null
      ? undefined
      : (JSON.parse(row.record) as { units: ExpenseUnits });
  const expense = expenseOf(row);
  return {
    expense,
    units: record?.units,
    split: expenseSplit(expense, row),
    personalItems: storedPersonalItems(row),
  };
}

/**
 * The way the expense has (LEDGER-287.5). With `money`, the way it has while its record's
 * money is that value, or while it has no record's money when that is null: what a merge
 * reads of the money it has just replaced.
 */
export async function readWay(
  database: SqlExecutor,
  id: string,
  money?: SyncMoney | null,
): Promise<ExpenseSplit | undefined> {
  const [row] = await readExpenseRows<SplitColumns>(
    database,
    'WHERE e.id = ?',
    [id],
    SPLIT_COLUMNS,
  );
  return (
    row &&
    expenseSplit(
      expenseOf(row),
      money === undefined
        ? row
        : {
            ...row,
            // As a record that holds only that money, or no record.
            splitRecord:
              money && JSON.stringify({ units: { money: { value: money } } }),
          },
    )
  );
}

/** The split the money of `expense` carries for `way`, the way it has (SYNC-435.2). */
export const splitOfWay = (
  expense: Pick<Expense, 'amountMinor' | 'shares'>,
  way: ExpenseSplit | undefined,
) => syncSplit(expense.amountMinor, wayBy(expense.shares, way));

/**
 * A group's expenses, those in the trash too, each with the split its money carries for the
 * way it has: what the group's first Invite records (SYNC-436.1).
 */
export async function listExpensesWithSplits(
  database: SqlExecutor,
  spaceId: string,
): Promise<{ expense: Expense; split?: SyncSplit }[]> {
  const rows = await readExpenseRows<SplitColumns>(
    database,
    'WHERE e.spaceId = ?',
    [spaceId],
    SPLIT_COLUMNS,
  );
  return rows.map((row) => {
    const expense = expenseOf(row);
    return { expense, split: splitOfWay(expense, expenseSplit(expense, row)) };
  });
}

/**
 * The expenses of the shared ledger `groupId` whose way was never sent (SYNC-437.3), those
 * in the trash too, by ID: the way the phone stores for each is written as another split
 * than its record's money carries, as the app that did not sync splits left it. Each comes
 * with that money carrying the stored way's split. A stored Equally beside money with no
 * split is the same, and is not one.
 * ponytail: every sync reads each expense of the ledger that stores a way, with its record,
 * and the code reads the record (storedJson); mark the sent ones in a column if that shows
 * up in a profile.
 */
export async function listUnsentWays(
  database: SqlExecutor,
  groupId: string,
): Promise<{ id: string; money: SyncMoney }[]> {
  const rows = await readExpenseRows<SplitColumns>(
    database,
    `WHERE e.spaceId = ? AND (e.id IN (SELECT expenseId FROM expense_splits_by_amount)
       OR e.id IN (SELECT expenseId FROM expense_splits))`,
    [groupId],
    SPLIT_COLUMNS,
  );
  const holds = (row: SplitColumns, ...path: string[]) =>
    storedJson(row.splitRecord, 'units', 'money', ...path) !== undefined;
  return rows
    .filter(
      (row) =>
        holds(row) &&
        (row.splitByAmountWay !== null ||
          row.splitWay !== 'equally' ||
          holds(row, 'value', 'split')),
    )
    .map((row) => {
      const held = heldMoney(row) as SyncMoney;
      const expense = expenseOf(row);
      const money = moneyWithSplit(
        held,
        splitOfWay(expense, storedSplit(expense, row)),
      );
      return { id: row.id, money, held };
    })
    .filter(({ money, held }) => !sameSyncUnitValue('money', money, held))
    .sort((a, b) => Number(a.id > b.id) - Number(a.id < b.id))
    .map(({ id, money }) => ({ id, money }));
}

/**
 * Which expenses to read for cards, and in what order: the order of LEDGER-28.1 when it names
 * none. Without a selection, every expense is read.
 */
export interface CardSelection {
  where: string;
  parameters: readonly SqlValue[];
  orderBy?: string;
  /**
   * Also read what only the details show: the way each expense has (LEDGER-287.5) and what a
   * personal one keeps of its receipt (LEDGER-635.2).
   */
  details?: boolean;
}

/**
 * The expenses `selection` picks, with their card sort keys, unsent clock and money to review.
 */
export async function listExpensesForCards(
  database: SqlExecutor,
  selection: CardSelection = { where: '', parameters: [] },
) {
  // Not in a build that names no API, and not for a read-only copy.
  const unsent = apiUrl()
    ? await readUnsentRecords(database, 'expense')
    : () => false;
  type DetailColumns = SplitColumns & PersonalItemColumns;
  const rows = await readExpenseRows<Partial<DetailColumns>>(
    database,
    selection.where,
    selection.parameters,
    selection.details ? `${SPLIT_COLUMNS} ${PERSONAL_ITEM_COLUMNS}` : '',
    selection.orderBy,
  );
  return rows.map((row) => {
    const expense = expenseOf(row);
    const changedBy = moneyWriter(row.heldRecord, row.moneyWriters);
    return {
      ...expense,
      ...(selection.details && {
        split: expenseSplit(expense, row as DetailColumns),
        personalItems: storedPersonalItems(row as DetailColumns),
      }),
      addedOrder: row.addedOrder,
      changedAt: row.changedAt,
      unsent: unsent(row.spaceId, row.id),
      ...moneyToReview(expense, row.overriddenMoney, row.heldRecord),
      ...(changedBy && { changedBy }),
    };
  });
}

function readExpenseRows<More = unknown>(
  database: SqlExecutor,
  where: string,
  parameters: readonly SqlValue[],
  /** More columns to read with each expense, each ending in a comma. */
  more = '',
  orderBy = 'e.date DESC, e.rowid DESC',
): Promise<(ExpenseRow & More)[]> {
  return database.all<ExpenseRow & More>(
    `
    SELECT e.*, e.rowid AS addedOrder, c.changedAt, m.money AS overriddenMoney,
      CASE WHEN m.money IS NOT NULL THEN (
        SELECT record FROM sync_records
        WHERE groupId = e.spaceId AND type = 'expense' AND id = e.id) END AS heldRecord,
      CASE WHEN m.money IS NOT NULL
        THEN ${moneyWriterSql('e.spaceId')} END AS moneyWriters, ${more}
      (SELECT json_group_array(json_object('participant', participant, 'amountMinor', amountMinor))
        FROM (SELECT participant, amountMinor FROM expense_payments
          WHERE expenseId = e.id ORDER BY position, rowid)) AS payments,
      (SELECT json_group_array(json_object('participant', participant, 'amountMinor', amountMinor))
        FROM (SELECT participant, amountMinor FROM expense_shares
          WHERE expenseId = e.id ORDER BY position, rowid)) AS shares
    FROM expenses AS e LEFT JOIN expense_changes AS c ON c.expenseId = e.id
      LEFT JOIN sync_own_money AS m ON m.expenseId = e.id AND m.overridden = 1
    ${where} ORDER BY ${orderBy}
  `,
    parameters,
  );
}

function expenseOf(row: ExpenseRow): Expense {
  const store = storedStore(row);
  return {
    id: row.id,
    title: row.title,
    amountMinor: row.amountMinor,
    currency: row.currency,
    date: row.date,
    category: {
      id: row.categoryId,
      name: row.categoryName,
      color: row.categoryColor,
    },
    ...(row.note === null ? {} : { note: row.note }),
    spaceId: row.spaceId,
    payments: JSON.parse(row.payments) as Share<string>[],
    shares: JSON.parse(row.shares) as Share<string>[],
    ...(row.trashOrder == null ? {} : { trashOrder: row.trashOrder }),
    ...(store && { store }),
  };
}

/**
 * The stores of the expenses that are not in the trash, personal ones and every group's, in
 * Recently Edited order (LEDGER-121.1), each store once, where it first appears and with the
 * short address, or none, it has there (LEDGER-486.1): branches of one name, and a store
 * typed in next to one of that name from the map, are stores of their own (LEDGER-253.7,
 * LEDGER-261.1). `center` is the location of the first expense whose store has one
 * (LEDGER-256.2).
 */
export async function listRecentStores(database: SqlExecutor) {
  const rows = await database.all<StoreColumns>(
    `SELECT e.storeName, e.storeAddress, e.storeLatitude, e.storeLongitude, e.storeShortAddress
     FROM expenses e WHERE e.storeName IS NOT NULL AND e.trashOrder IS NULL
     ORDER BY ${RECENTLY_EDITED}`,
  );
  const stores: Store[] = [];
  // The stores listed so far under each name, so a ledger with many stores is read through
  // once and a row is compared only with the stores of its own name.
  const named = new Map<string, Store[]>();
  let center: { latitude: number; longitude: number } | undefined;
  for (const row of rows) {
    const store = storedStore(row)!;
    if (!center && store.latitude !== null)
      center = { latitude: store.latitude, longitude: store.longitude! };
    const branches = named.get(store.name);
    if (!branches) named.set(store.name, [store]);
    else if (branches.some((listed) => sameStore(listed, store))) continue;
    else branches.push(store);
    stores.push(store);
  }
  return { stores, center };
}

export type RecentStores = Awaited<ReturnType<typeof listRecentStores>>;

/** `work`, done once for each different name. */
function oncePerName<T>(work: (name: string) => T) {
  const done = new Map<string, T>();
  return (name: string): T => {
    if (!done.has(name)) done.set(name, work(name));
    return done.get(name)!;
  };
}

/** What tells that an expense is at the store of this name: its title or its store (LEDGER-521.1). */
function namesAt(storeName: string): {
  merchant: Merchant | undefined;
  titles: string[];
  stores: (string | Merchant)[];
} {
  const key = storeNameKey(storeName);
  const merchant = storeMerchant(storeName);
  return {
    merchant,
    titles: merchant
      ? [key, ...[merchant.name, ...merchant.aliases].map(storeNameKey)]
      : [key],
    stores: merchant ? [key, merchant] : [key],
  };
}

/** Whether an expense is at the store of this name (LEDGER-521.1). */
export function isAtStore(
  { title, store }: { title: string; store: string | null },
  storeName: string,
) {
  const { titles, stores } = namesAt(storeName);
  return (
    titles.includes(storeNameKey(title)) ||
    (store !== null &&
      namesAt(store).stores.some((key) => stores.includes(key)))
  );
}

/**
 * The ID of the category of the space `spaceId` that the expenses on this phone, or else the
 * merchant list, give a store's name as a receipt or a bank prints it; undefined when neither
 * gives one (LEDGER-520.1 to LEDGER-525.1, LEDGER-532.1, CATEGORIES-86.1).
 */
export const categoryForStore = async (
  database: SqlExecutor,
  storeName: string,
  spaceId: string,
): Promise<string | undefined> =>
  (await categoriesForStores(database, [storeName], spaceId)).get(storeName);

/** The same for many names, from one read of the expenses: each name that gets a category, with its ID. */
export async function categoriesForStores(
  database: SqlExecutor,
  storeNames: readonly string[],
  spaceId: string,
): Promise<Map<string, string>> {
  const answers = new Map<string, string>();
  const asked = [...new Set(storeNames)]
    .filter((name) => storeNameKey(name) !== '')
    .map((name) => ({ name, ...namesAt(name) }));
  if (asked.length === 0) return answers;
  // ponytail: reads every expense, and the code compares the names; keep each one's key in a
  // column if that shows up in a profile.
  // Both reads are queued together, so no write comes between them.
  const [expenses, categories] = await Promise.all([
    database.all<{
      title: string;
      store: string | null;
      spaceId: string;
      categoryId: string;
      categoryName: string;
    }>(
      `SELECT e.title, e.storeName AS store, e.spaceId, c.id AS categoryId, c.name AS categoryName
       FROM expenses e JOIN categories c ON c.id = e.categoryId
       WHERE e.trashOrder IS NULL AND c.isUncategorized = 0
       ORDER BY e.spaceId = ? DESC, ${RECENTLY_EDITED}`,
      [spaceId],
    ),
    // The categories that can be given, in stored order (CATEGORIES-7.6).
    database.all<{ id: string; name: string }>(
      `SELECT id, name FROM categories
       WHERE spaceId = ? AND isArchived = 0 AND isUncategorized = 0 ORDER BY position`,
      [spaceId],
    ),
  ]);
  const named = oncePerName((name) =>
    categories.find(
      (category) => categoryNameKey(category.name) === categoryNameKey(name),
    ),
  );
  // The names by what an expense there can have, so that each expense is looked at once.
  const byTitle = new Map<string, string[]>();
  const byStore = new Map<string | Merchant, string[]>();
  for (const { name, titles, stores } of asked) {
    for (const key of titles)
      byTitle.set(key, [...(byTitle.get(key) ?? []), name]);
    for (const key of stores)
      byStore.set(key, [...(byStore.get(key) ?? []), name]);
  }
  // Most expenses repeat a title and a store, and no other work comes in between.
  const atTitle = oncePerName(
    (title) => byTitle.get(storeNameKey(title)) ?? [],
  );
  const atStore = oncePerName((store) =>
    namesAt(store).stores.flatMap((key) => byStore.get(key) ?? []),
  );
  for (const { title, store, ...expense } of expenses) {
    if (answers.size === asked.length) break;
    const names = [
      ...atTitle(title),
      ...(store === null ? [] : atStore(store)),
    ].filter((name) => !answers.has(name));
    if (names.length === 0) continue;
    const category =
      expense.spaceId === spaceId
        ? categories.find(({ id }) => id === expense.categoryId)
        : named(expense.categoryName);
    if (category) for (const name of names) answers.set(name, category.id);
  }
  for (const { name, merchant } of asked) {
    const category =
      merchant && !answers.has(name) ? named(merchant.category) : undefined;
    if (category) answers.set(name, category.id);
  }
  return answers;
}

type ExpenseInput = Pick<
  Expense,
  'title' | 'amountMinor' | 'currency' | 'date' | 'note'
> & {
  categoryId: string;
  /**
   * The store the form changed the expense's to, or null when it took the store off. Left
   * out, the expense keeps the store it has (LEDGER-262.2).
   */
  store?: Store | null;
  /**
   * What a personal expense keeps of its receipt (LEDGER-635.2). Left out, it keeps nothing,
   * and so does a group's, whose items are its split's (LEDGER-637.2).
   */
  personalItems?: PersonalItems;
  /** The IDs of the recorded payments of the payment that a new expense enters (LEDGER-738.1). */
  entersPayment?: readonly string[];
};

/**
 * `leftTrash` are the expenses an applied event took out of the trash. `placed` is the expense the
 * user just added in New Expense or put back from the trash on this phone (LEDGER-117.2).
 */
type ExpenseListener = (
  leftTrash?: ReadonlySet<string>,
  placed?: string,
) => void;
const listeners = new WeakMap<Database, Set<ExpenseListener>>();

/** Mounted screens also refresh while another screen covers them. */
export function subscribeToExpenses(
  database: Database,
  listener: ExpenseListener,
) {
  let subscribers = listeners.get(database);
  if (!subscribers) {
    subscribers = new Set();
    listeners.set(database, subscribers);
  }
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

export function notifyExpensesChanged(
  database: Database,
  leftTrash?: ReadonlySet<string>,
  placed?: string,
) {
  listeners.get(database)?.forEach((listener) => listener(leftTrash, placed));
}

/** A group's expense that one member pays in full, shared by `participants`. */
export interface GroupSplit {
  groupId: string;
  payerId: string;
  participants: string[];
}

/**
 * A group's expense with what each payer pays, in the payers' order, and how it is split
 * (LEDGER-54.3).
 */
export type PaidSplit = {
  groupId: string;
  payments: Share<string>[];
} & SplitBy;

/**
 * A group's expense whose Edit Expense opened with its money locked (LEDGER-60.6,
 * LEDGER-411.1): a save keeps the amount, the payments, the shares and the way it stores.
 */
export interface LockedSplit {
  groupId: string;
  locked: true;
}

const sameMoney = (left: Expense, right: Expense) =>
  left.amountMinor === right.amountMinor &&
  left.currency === right.currency &&
  sameShares(left.payments, right.payments) &&
  sameShares(left.shares, right.shares);

export class ArchivedExpenseError extends Error {}
// The expense's group is a read-only copy: nothing of it is changed (LEDGER-221.1).
export { ReadOnlyCopyError };

/**
 * Write the expense and its ordered allocations, keeping an existing expense's rowid. The way
 * the phone stores for an existing expense goes when this gives its money another value
 * (LEDGER-288.3); a save by the form stores its own way afterwards (LEDGER-56.8).
 */
export async function writeExpenseRows(
  transaction: SqlExecutor,
  expense: Expense,
  existing: boolean,
  eventMs?: number | null,
) {
  const { id, category, payments, shares } = expense;
  const values = [
    expense.title,
    expense.amountMinor,
    expense.currency,
    expense.date,
    category.id,
    category.name,
    category.color,
    expense.note ?? null,
    expense.spaceId,
    expense.trashOrder ?? null,
    id,
  ];
  if (existing) {
    const before = (await readExpense(transaction, id))!;
    if (!sameMoney(before, expense)) await deleteSplit(transaction, id);
    await transaction.run(
      `UPDATE expenses SET title = ?, amountMinor = ?, currency = ?, date = ?,
       categoryId = ?, categoryName = ?, categoryColor = ?, note = ?, spaceId = ?, trashOrder = ? WHERE id = ?`,
      values,
    );
    await transaction.run('DELETE FROM expense_payments WHERE expenseId = ?', [
      id,
    ]);
    await transaction.run('DELETE FROM expense_shares WHERE expenseId = ?', [
      id,
    ]);
    if (expense.trashOrder === undefined)
      await forgetSeenDeletion(transaction, id);
  } else {
    await transaction.run(
      `INSERT INTO expenses (title, amountMinor, currency, date, categoryId, categoryName, categoryColor,
       note, spaceId, trashOrder, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      values,
    );
  }
  for (const [table, allocations] of [
    ['expense_payments', payments],
    ['expense_shares', shares],
  ] as const) {
    for (const [position, share] of allocations.entries())
      await transaction.run(
        `INSERT INTO ${table} (expenseId, participant, amountMinor, position) VALUES (?, ?, ?, ?)`,
        [id, share.participant, share.amountMinor, position],
      );
  }
  await recordExpenseChanges(transaction, [id], eventMs);
}

/**
 * Save the expense and its ordered allocations together, or leave all of them unchanged.
 * An edit of a shared ledger's expense saves only the units that differ from `opened`,
 * the values and any stamps its form opened with, and leaves the others as they are
 * stored, whatever was applied meanwhile (SYNC-23.6). Its money is one of them, with the
 * way: it differs when the form's way is written as another split than `openedWay`, the way
 * the expense had when the form opened, if every share stays the same. Without `opened`, the
 * edit is taken as made on what the record holds now and on the way the expense has now.
 * Whether the money is locked is the form's to say, which decides it as it opens
 * (LEDGER-60.6): a `split` that is not locked is saved whoever pays and shares the stored
 * expense by now.
 */
export async function saveExpense(
  database: Database,
  identity: LocalIdentity,
  input: ExpenseInput,
  original?: Expense,
  split?: GroupSplit | PaidSplit | LockedSplit,
  opened?: UnitBaseline<SyncUnits['expense']>,
  openedWay?: ExpenseSplit,
): Promise<void> {
  const id = await database.transaction(async (transaction) => {
    const spaceId = split?.groupId ?? identity.personalSpaceId;
    const existing = original
      ? await readExpense(transaction, original.id)
      : undefined;
    if (original && !existing) throw new Error('Expense not found');
    let amountMinor = input.amountMinor;
    let payments = [
      { participant: identity.personalParticipantId, amountMinor },
    ];
    let shares = payments;
    if (
      existing &&
      existing.spaceId !== identity.personalSpaceId &&
      existing.spaceId !== spaceId
    )
      throw new Error('A group expense cannot change spaces');
    const shared = split && (await sharedGroup(transaction, spaceId));
    const stored =
      shared && existing?.spaceId === spaceId
        ? await readSyncRecord(transaction, spaceId, 'expense', existing.id)
        : undefined;
    const since = stored && (opened ?? (stored.record.units as ExpenseUnits));
    // The expense those units belong to: `original` is the one the form opened with.
    const before = opened ? original : existing;
    // What the form could change of them: it has no field for the store, and its money
    // carries the split the way it opened with is written as (SYNC-23.6).
    const sinceOnForm =
      since &&
      storedExpenseUnits(
        since,
        splitOfWay(
          before!,
          opened ? openedWay : await readWay(transaction, before!.id),
        ),
      );
    // The group's members and former members, while the save takes the payers and the
    // sharers from the form: they have to be among them. The form offers only members, and
    // keeps one whom another phone removed while it was open (LEDGER-412.1).
    let formMembers: ReadonlySet<string> | undefined;
    // The shares the form's way gives, while the save takes them from the form.
    let allocations: Share<string>[] | undefined;
    if (split) {
      const [group] = await transaction.all<{
        archived: number;
        readOnly: string | null;
      }>(
        `SELECT g.archived, s.readOnly FROM groups g
         LEFT JOIN sync_groups s ON s.groupId = g.id WHERE g.id = ?`,
        [spaceId],
      );
      if (!group) throw new Error('Group not found');
      // A copy that is archived too is a copy first (LEDGER-221.1).
      if (group.readOnly) throw new ReadOnlyCopyError();
      if (group.archived) throw new ArchivedExpenseError();
      if ('locked' in split) {
        // The money stays as it is stored, also when an event applied while the form was
        // open changed it (LEDGER-60.6, LEDGER-411.1). Only Edit Expense locks its money, so
        // a locked split comes with the expense it opened, which `existing` is.
        amountMinor = existing!.amountMinor;
        payments = existing!.payments;
        shares = existing!.shares;
      } else {
        const members = await transaction.all<{ id: string }>(
          'SELECT id FROM group_members WHERE groupId = ?',
          [spaceId],
        );
        allocations = splitShares(amountMinor, split);
        const paid =
          'payments' in split
            ? split.payments
            : [{ participant: split.payerId, amountMinor }];
        if (!allocations || !paysInFull(paid, amountMinor))
          throw new Error('Invalid split');
        payments = paid;
        shares = allocations;
        formMembers = new Set(members.map((member) => member.id));
      }
    }
    // A shared ledger's expense keeps its category, with the name and color it stores,
    // unless the form names another: also one that was renamed since, or is gone
    // (LEDGER-27.2, SYNC-41.2).
    let category =
      since && input.categoryId === before?.category.id
        ? existing?.category
        : undefined;
    const keepCategory = category !== undefined;
    if (!category) {
      const [selected] = await transaction.all<Expense['category']>(
        'SELECT id, name, color FROM categories WHERE id = ? AND spaceId = ?',
        [input.categoryId, spaceId],
      );
      if (!selected) throw new Error('Category not found');
      category = selected;
    }
    const id = existing?.id ?? (await createUuid(transaction));
    let expense: Expense = {
      id,
      spaceId,
      title: input.title.trim(),
      date: input.date,
      note: input.note?.trim() || undefined,
      category,
      amountMinor,
      // The form shows the amount in the currency the expense had when it opened.
      currency:
        since?.money?.value.currency ?? existing?.currency ?? input.currency,
      payments,
      shares,
      trashOrder: existing?.trashOrder,
    };
    // The form's way, unless it has none, and the split the money carries for it (SYNC-435.2).
    const way =
      split && !('locked' in split) && !('shares' in split) ? split : undefined;
    const units: Partial<SyncUnits['expense']> = expenseSyncValues(
      expense,
      way && syncSplit(amountMinor, way),
    );
    // Whether the save leaves a shared ledger's expense the money it stores.
    let moneyKept = false;
    if (existing && since) {
      // Not changed on the form: whether the expense is in the trash, the category it left
      // as it was, and the money of an expense whose form opened locked, kept above.
      delete units.trashed;
      if (keepCategory) delete units.category;
      if (!formMembers) delete units.money;
      else {
        // A stored payment of 0 is no payer on the form. When the form's money differs
        // from the stored money only in those, it has not changed, and the stored money
        // stays; once anything else of it changed, the payments are written without
        // them, on the phone and in the event alike (LEDGER-56.8).
        const stored = { ...units.money!, payments: before!.payments };
        if (
          sameShares(
            payments,
            before!.payments.filter((payment) => payment.amountMinor !== 0),
          ) &&
          !('money' in changedUnits({ money: stored }, sinceOnForm!))
        )
          units.money = stored;
      }
      const changed = changedUnits(units, sinceOnForm!);
      if (!('money' in changed)) {
        // The money stays as it is stored, whoever pays and shares it now, with the
        // split it carries and the way the expense has (LEDGER-56.8).
        formMembers = undefined;
        delete units.money;
        moneyKept = true;
      }
      const form = expense;
      const from = (unit: string) => (unit in changed ? form : existing);
      expense = {
        ...existing,
        title: from('title').title,
        date: from('date').date,
        note: from('note').note,
        category: from('category').category,
        ...moneyWithoutSplit(from('money')),
      };
    }
    if (
      split &&
      formMembers &&
      [...expense.payments, ...expense.shares].some(
        (share) => !formMembers.has(share.participant),
      )
    )
      throw new Error('Member not found');
    await writeExpenseRows(transaction, expense, !!existing);
    if (existing && since) {
      // A shared ledger's expense: the way goes with the money. A save that wrote the money
      // stores the form's way, or none when the form has none; one that left the money as it
      // was stores nothing of the form's way (LEDGER-56.8).
      if (!moneyKept) {
        if (way) await writeSplit(transaction, id, way);
        else await deleteSplit(transaction, id);
      }
    } else if (way && allocations && sameShares(expense.shares, allocations))
      // The form's way, when the shares now stored are the ones it gave: not while the form
      // had none, nor while a locked form keeps the money as it was stored.
      await writeSplit(transaction, id, way);
    await writePersonalItems(transaction, id, input.personalItems);
    // The store is a unit of its own (SYNC-22.4, SYNC-23.6). An edit writes the form's store
    // when it differs from the one the expense had when the form opened, based on the stamp
    // the record's unit had then; an expense new to the ledger carries the store it holds.
    // The other units are compared as the form held them, the money with the way it opened
    // with, each based on the stamp its unit had then.
    let baseline: UnitBaseline | undefined = sinceOnForm && {
      ...sinceOnForm,
      ...(since!.store && { store: since!.store }),
    };
    if (shared && since) {
      if (input.store !== undefined) {
        units.store = syncStore(input.store);
        baseline = {
          ...baseline,
          store: { value: syncStore(before?.store), stamp: since.store?.stamp },
        };
      }
    } else if (shared) {
      const store = input.store === undefined ? existing?.store : input.store;
      if (store) units.store = syncStore(store);
    }
    if (shared)
      await writeLocalChange(
        transaction,
        shared,
        'expense',
        id,
        units,
        baseline,
      );
    if (input.store !== undefined) {
      // A save that writes the store keeps no stamp for it (SYNC-411.4).
      await writeStore(transaction, id, input.store, 'storeStamp = NULL');
    }
    if (!existing) await revealPlacedExpense(transaction, expense);
    if (input.entersPayment)
      await markEntered(transaction, input.entersPayment, id);
    return id;
  });
  notifyExpensesChanged(database, undefined, original ? undefined : id);
}

export const savePersonalExpense = saveExpense;
