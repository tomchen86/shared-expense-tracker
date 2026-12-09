import {
  isStamp,
  type Share,
  type SyncRecord,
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
import {
  UNSENT_EVENTS,
  changedUnits,
  expenseSyncValues,
  storedExpenseUnits,
  readSyncRecord,
  sharedGroup,
  writeLocalChange,
  type SharedGroup,
  type UnitBaseline,
} from '../sync/records';
import { forgetSeenDeletion } from './deleted';
import { revealPlacedExpense } from './list-filter-storage';
import { paysInFull } from './payer-amounts';
import {
  SPLIT_COLUMNS,
  expenseSplit,
  sameShares,
  splitShares,
  wayOf,
  writeSplit,
  type ExpenseSplit,
  type SplitBy,
  type SplitColumns,
} from './split';

/** Where an expense was made (LEDGER-252.2): a name, which may have an address and a location. */
export interface Store {
  name: string;
  address: string | null;
  /** Both, in degrees, or neither. */
  latitude: number | null;
  longitude: number | null;
}

/** The value of an expense's store unit (SYNC-22.2): only the four fields, or null. */
export const syncStore = (store?: Store | null): SyncStore =>
  store
    ? {
        name: store.name,
        address: store.address,
        latitude: store.latitude,
        longitude: store.longitude,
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
    `UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ?
     ${more ? `, ${more}` : ''} WHERE id = ?`,
    [
      value?.name ?? null,
      value?.address ?? null,
      value?.latitude ?? null,
      value?.longitude ?? null,
      id,
    ],
  );
}

/**
 * The stamp the app that did not sync stores kept for the expense's store, or undefined
 * when it kept none or what it kept is no stamp (SYNC-411.1).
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

/** Whether the two are one store, or neither is a store (LEDGER-261.1). */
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

interface ExpenseRow extends Omit<
  Expense,
  'category' | 'note' | 'payments' | 'shares' | 'trashOrder' | 'store'
> {
  storeName: string | null;
  storeAddress: string | null;
  storeLatitude: number | null;
  storeLongitude: number | null;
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
  /** The split the money unit of such an expense holds, which no screen shows. */
  heldSplit: string | null;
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
 * The expense as Edit Expense opens with it, the way it has (LEDGER-287.1) and, for a shared
 * ledger's expense, the units its record holds then. One statement reads them all, so no
 * event is applied between them: a save bases on these stamps (SYNC-23.4).
 */
export async function readExpenseToEdit(
  database: SqlExecutor,
  id: string,
): Promise<
  | {
      expense: Expense;
      units?: ExpenseUnits;
      split?: ExpenseSplit;
      /** `moneyReplacements` of the expense as this read found its money (LEDGER-56.5). */
      replaced: number;
    }
  | undefined
> {
  const [row] = await readExpenseRows<{ record: string | null } & SplitColumns>(
    database,
    'WHERE e.id = ?',
    [id],
    `(SELECT record FROM sync_records
      WHERE groupId = e.spaceId AND type = 'expense' AND id = e.id) AS record,
     ${SPLIT_COLUMNS}`,
  );
  if (!row) return undefined;
  // Read in the row's own continuation: the database runs one statement or transaction at
  // a time, so no replacement lies between the row and this count.
  const replaced = moneyReplacements(id);
  const record =
    row.record === null
      ? undefined
      : (JSON.parse(row.record) as { units: ExpenseUnits });
  const expense = expenseOf(row);
  return {
    expense,
    units: record?.units,
    split: expenseSplit(expense, row),
    replaced,
  };
}

/**
 * Which expenses to read for cards, and in what order: the order of LEDGER-28.1 when it names
 * none. Without a selection, every expense is read.
 */
export interface CardSelection {
  where: string;
  parameters: readonly SqlValue[];
  orderBy?: string;
  /** Also read the way each expense has (LEDGER-287.1), which the details show. */
  split?: boolean;
}

/**
 * The expenses `selection` picks, with their card sort keys, unsent clock and money to review.
 */
export async function listExpensesForCards(
  database: SqlExecutor,
  selection: CardSelection = { where: '', parameters: [] },
) {
  const unsent = apiUrl()
    ? `(e.spaceId, e.id) IN (
         SELECT o.groupId, json_extract(o.content, '$.id') FROM ${UNSENT_EVENTS} o
         JOIN sync_groups g ON g.groupId = o.groupId
         WHERE g.readOnly IS NULL AND json_extract(o.content, '$.type') = 'expense'
       )`
    : '0';
  const rows = await readExpenseRows<
    { unsent: number } & Partial<SplitColumns>
  >(
    database,
    selection.where,
    selection.parameters,
    `${unsent} AS unsent,${selection.split ? SPLIT_COLUMNS : ''}`,
    selection.orderBy,
  );
  return rows.map((row) => {
    const expense = expenseOf(row);
    return {
      ...expense,
      ...(selection.split && {
        split: expenseSplit(expense, row as SplitColumns),
      }),
      addedOrder: row.addedOrder,
      changedAt: row.changedAt,
      unsent: row.unsent === 1,
      yours: moneyToReview(expense, row.overriddenMoney, row.heldSplit),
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
        SELECT json_extract(record, '$.units.money.value.split') FROM sync_records
        WHERE groupId = e.spaceId AND type = 'expense' AND id = e.id) END AS heldSplit, ${more}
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
    ...(row.storeName === null
      ? {}
      : {
          store: {
            name: row.storeName,
            address: row.storeAddress,
            latitude: row.storeLatitude,
            longitude: row.storeLongitude,
          },
        }),
  };
}

/**
 * The stores of the expenses that are not in the trash, personal ones and every group's, in
 * Recently Edited order (LEDGER-121.1), each name once (LEDGER-253.3). A name's address and
 * location are those of the first expense that has a location for it, else of the first.
 * `center` is the location of the first expense whose store has one (LEDGER-256.2).
 */
export async function listRecentStores(database: SqlExecutor) {
  const rows = await database.all<Store>(
    `SELECT e.storeName AS name, e.storeAddress AS address,
       e.storeLatitude AS latitude, e.storeLongitude AS longitude
     FROM expenses e WHERE e.storeName IS NOT NULL AND e.trashOrder IS NULL
     ORDER BY (SELECT changedAt FROM expense_changes WHERE expenseId = e.id) DESC, e.rowid DESC`,
  );
  const stores: Store[] = [];
  // Where each name is in `stores`, so a ledger with many stores is read through once.
  const places = new Map<string, number>();
  for (const row of rows) {
    const known = places.get(row.name);
    if (known === undefined) places.set(row.name, stores.push(row) - 1);
    else if (stores[known].latitude === null && row.latitude !== null)
      stores[known] = row;
  }
  const located = rows.find((row) => row.latitude !== null);
  return {
    stores,
    center: located && {
      latitude: located.latitude!,
      longitude: located.longitude!,
    },
  };
}

export type RecentStores = Awaited<ReturnType<typeof listRecentStores>>;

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

const sameMoney = (left: Expense, right: Expense) =>
  left.amountMinor === right.amountMinor &&
  left.currency === right.currency &&
  sameShares(left.payments, right.payments) &&
  sameShares(left.shares, right.shares);

export class ArchivedExpenseError extends Error {}
/** The expense's group is a read-only copy: nothing of it is changed (LEDGER-221.1). */
export class ReadOnlyCopyError extends Error {}

// How often each expense's money unit took another value than the one its form saved,
// since the app started: a form reads it when it opens and again when it saves
// (LEDGER-56.5). ponytail: in memory, one number per replaced expense; a form does not
// outlive the app either.
const replacements = new Map<string, number>();
export const moneyReplacements = (expenseId: string) =>
  replacements.get(expenseId) ?? 0;

/**
 * The expense's money unit took another value, if only in the split it carries: the way
 * the phone stores for it goes (LEDGER-288.2).
 */
export async function forgetWay(transaction: SqlExecutor, expenseId: string) {
  replacements.set(expenseId, moneyReplacements(expenseId) + 1);
  await transaction.run('DELETE FROM expense_splits WHERE expenseId = ?', [
    expenseId,
  ]);
}

/**
 * Write the expense and its ordered allocations, keeping an existing expense's rowid. The way
 * the phone stores for an existing expense goes when this gives its money another value
 * (LEDGER-288.2); a save by the form stores its own way afterwards (LEDGER-56.5).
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
    if (!sameMoney(before, expense)) await forgetWay(transaction, id);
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
 * stored, whatever was applied meanwhile (SYNC-23.4). Without `opened`, the edit is taken
 * as made on what the record holds now.
 */
export async function saveExpense(
  database: Database,
  identity: LocalIdentity,
  input: ExpenseInput,
  original?: Expense,
  split?: GroupSplit | PaidSplit,
  opened?: UnitBaseline<SyncUnits['expense']>,
  /** `moneyReplacements` of the expense when the form opened. */
  replacedAtOpen?: number,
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
    // What the form could change of them: it has no field for the store or the split.
    const sinceOnForm = since && storedExpenseUnits(since);
    // The expense those units belong to: `original` is the one the form opened with.
    const before = opened ? original : existing;
    // The group's members, while the save takes the payer and the sharers from the form:
    // they have to be among them.
    let currentMembers: ReadonlySet<string> | undefined;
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
      const members = await transaction.all<{ id: string; removed: number }>(
        'SELECT id, removed FROM group_members WHERE groupId = ?',
        [spaceId],
      );
      const current = new Set(
        members.filter((member) => !member.removed).map((member) => member.id),
      );
      const locked =
        existing?.spaceId === spaceId &&
        // A stored payment of 0 makes nobody a payer (LEDGER-55.3, LEDGER-60.3).
        [
          ...existing.payments.filter((payment) => payment.amountMinor !== 0),
          ...existing.shares,
        ].some((share) => !current.has(share.participant));
      if (locked) {
        amountMinor = existing.amountMinor;
        payments = existing.payments;
        shares = existing.shares;
      } else {
        allocations = splitShares(amountMinor, split);
        const paid =
          'payments' in split
            ? split.payments
            : [{ participant: split.payerId, amountMinor }];
        if (!allocations || !paysInFull(paid, amountMinor))
          throw new Error('Invalid split');
        payments = paid;
        shares = allocations;
        currentMembers = current;
      }
    }
    // A shared ledger's expense keeps its category, with the name and color it stores,
    // unless the form names another: also one that was renamed since, or is gone
    // (LEDGER-27.2, SYNC-41.1).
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
    const units: Partial<SyncUnits['expense']> = expenseSyncValues(expense);
    // Whether the stored money is this save's, or was never replaced while the form was
    // open: not even by a value that came back to the opened one (LEDGER-56.5).
    let ownMoney = true;
    if (existing && since) {
      // Not changed on the form: whether the expense is in the trash, the category it left
      // as it was, and the money of an expense with a former member, kept above.
      delete units.trashed;
      if (keepCategory) delete units.category;
      if (!currentMembers) delete units.money;
      else {
        // A stored payment of 0 is no payer on the form. When the form's money differs
        // from the stored money only in those, it has not changed, and the stored money
        // stays; once anything else of it changed, the payments are written without
        // them, on the phone and in the event alike (LEDGER-56.5).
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
      const money = 'money' in changed ? units.money : undefined;
      if (!money) {
        // The money stays as it is stored, whoever pays and shares it now, with the
        // split it holds.
        currentMembers = undefined;
        delete units.money;
        ownMoney =
          replacedAtOpen === undefined ||
          moneyReplacements(existing.id) === replacedAtOpen;
      } else {
        // The split the money unit holds at this moment still describes money whose
        // amount, currency and shares the save leaves as they are, so it goes with it;
        // any other money is written without one (SYNC-392.1).
        const held = (stored.record.units as ExpenseUnits).money?.value;
        if (
          held?.split &&
          money.amountMinor === held.amountMinor &&
          money.currency === held.currency &&
          sameShares(money.shares, held.shares)
        )
          units.money = { ...money, split: held.split };
      }
      const form = expense;
      const from = (unit: string) => (unit in changed ? form : existing);
      expense = {
        ...existing,
        title: from('title').title,
        date: from('date').date,
        note: from('note').note,
        category: from('category').category,
        ...expenseSyncValues(from('money')).money,
      };
    }
    if (
      split &&
      currentMembers &&
      [...expense.payments, ...expense.shares].some(
        (share) => !currentMembers.has(share.participant),
      )
    )
      throw new Error('Member not found');
    await writeExpenseRows(transaction, expense, !!existing);
    // The form's way, when the shares now stored are the ones it gave (LEDGER-56.5): not
    // while the form had none, nor while the stored money was replaced since the form
    // opened and this save left it as it was, even with the same shares (LEDGER-288.2).
    const way = split && wayOf(split);
    if (
      way &&
      ownMoney &&
      allocations &&
      sameShares(expense.shares, allocations)
    )
      await writeSplit(transaction, id, way, split);
    // The store is a unit of its own (SYNC-22.2, SYNC-23.4). An edit writes the form's store
    // when it differs from the one the expense had when the form opened, based on the stamp
    // the record's unit had then; an expense new to the ledger carries the store it holds.
    let baseline = since;
    if (shared && since) {
      if (input.store !== undefined) {
        units.store = syncStore(input.store);
        baseline = {
          ...since,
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
      // A save that writes the store keeps no stamp for it (SYNC-411.1).
      await writeStore(transaction, id, input.store, 'storeStamp = NULL');
    }
    if (!existing) await revealPlacedExpense(transaction, expense);
    return id;
  });
  notifyExpensesChanged(database, undefined, original ? undefined : id);
}

export const savePersonalExpense = saveExpense;
