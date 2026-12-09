import { currencyDecimals } from '@shared-expense/domain';
import { createUuid, type Database, type SqlExecutor } from '../storage';
import {
  ArchivedExpenseError,
  ReadOnlyCopyError,
  notifyExpensesChanged,
} from './expenses';
import { clearListFilter } from './list-filter-storage';
import type { Dates } from './list-period';
import type { ListOrder } from './list-order';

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

const COLUMNS =
  'r.id, r.spaceId, r.date, r.amountMinor, r.currency, r.payer, r.receiver';

/**
 * Every stored repayment, those in the trash too, or those of the group `spaceId`, in the order
 * they were recorded.
 */
export function listRepayments(
  database: SqlExecutor,
  spaceId?: string,
): Promise<Repayment[]> {
  return database.all<Repayment>(
    `SELECT ${COLUMNS} FROM repayments AS r
     WHERE ?1 IS NULL OR r.spaceId = ?1 ORDER BY r.rowid`,
    [spaceId ?? null],
  );
}

/**
 * The next place in the trash, which a group's expenses and repayments share: Deleted Expenses
 * lists both by it, the last one moved there first (LEDGER-241.2, LEDGER-379.1).
 */
export const NEXT_TRASH_ORDER = `(SELECT COALESCE(MAX(trashOrder), 0) + 1 FROM (
  SELECT trashOrder FROM expenses UNION ALL SELECT trashOrder FROM repayments))`;

/** Throws what the forms tell apart: a read-only copy, also an archived one, then an archived group. */
async function checkGroupOpen(transaction: SqlExecutor, groupId: string) {
  const [group] = await transaction.all<{
    archived: number;
    readOnly: string | null;
  }>(
    `SELECT g.archived, s.readOnly FROM groups g
     LEFT JOIN sync_groups s ON s.groupId = g.id WHERE g.id = ?`,
    [groupId],
  );
  if (!group) throw new Error('Group not found');
  if (group.readOnly) throw new ReadOnlyCopyError();
  if (group.archived) throw new ArchivedExpenseError();
}

/**
 * Stores a new repayment of a group, on this phone only: no sync event and no sync record
 * (LEDGER-344.1, LEDGER-354.2). Throws ReadOnlyCopyError for a read-only copy, also an archived
 * one, and ArchivedExpenseError for an archived group (LEDGER-349.1). The group's screen then
 * shows its row: its filter is removed, and its period moves as for a placed expense
 * (LEDGER-352.1).
 */
export async function saveRepayment(
  database: Database,
  repayment: Omit<Repayment, 'id'>,
): Promise<void> {
  const { spaceId, date, amountMinor, currency, payer, receiver } = repayment;
  const id = await database.transaction(async (transaction) => {
    await checkGroupOpen(transaction, spaceId);
    // The table checks the amount and that the two differ; the form gives the rest.
    const id = await createUuid(transaction);
    await transaction.run(
      `INSERT INTO repayments
         (id, spaceId, date, amountMinor, currency, payer, receiver, recordedAt, addedAfter)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM expenses ORDER BY rowid DESC LIMIT 1))`,
      [id, spaceId, date, amountMinor, currency, payer, receiver, Date.now()],
    );
    await clearListFilter(transaction, spaceId);
    return id;
  });
  notifyExpensesChanged(database, undefined, id);
}

/**
 * Stores an edit of a repayment that is not in the trash, under its ID and in its group, on this
 * phone only (LEDGER-374.1, LEDGER-383.1): who paid and received, the amount, the currency and
 * the date. Its place within its day stays, and the group's screen keeps its period and its
 * filter. Throws as saveRepayment does for a read-only copy and an archived group
 * (LEDGER-376.1), and when there is no such repayment.
 */
export async function updateRepayment(
  database: Database,
  id: string,
  values: Omit<Repayment, 'id' | 'spaceId'>,
): Promise<void> {
  const { date, amountMinor, currency, payer, receiver } = values;
  await database.transaction(async (transaction) => {
    const [stored] = await transaction.all<{ spaceId: string }>(
      'SELECT spaceId FROM repayments WHERE id = ? AND trashOrder IS NULL',
      [id],
    );
    if (!stored) throw new Error('Repayment not found');
    await checkGroupOpen(transaction, stored.spaceId);
    await transaction.run(
      `UPDATE repayments SET date = ?, amountMinor = ?, currency = ?, payer = ?, receiver = ?,
         changedAt = ? WHERE id = ?`,
      [date, amountMinor, currency, payer, receiver, Date.now(), id],
    );
  });
  notifyExpensesChanged(database);
}

/**
 * Moves a repayment to its group's trash or back, on this phone only (LEDGER-377.1,
 * LEDGER-381.1, LEDGER-383.1): the name its group has now, or undefined when nothing changed.
 * A repayment of an archived group stays out of the trash, and one of a read-only copy stays
 * where it is (LEDGER-376.1). A restored one shows on its group's screen as a new one does:
 * the screen's filter is removed and its period moves (LEDGER-352.1).
 */
export async function setRepaymentTrashed(
  database: Database,
  id: string,
  trashed: boolean,
): Promise<{ groupName: string } | undefined> {
  const group = await database.transaction(async (transaction) => {
    const { changes } = await transaction.run(
      `UPDATE repayments SET changedAt = ?1, trashOrder = ${
        trashed
          ? `${NEXT_TRASH_ORDER} WHERE trashOrder IS NULL AND NOT EXISTS
               (SELECT 1 FROM groups WHERE id = repayments.spaceId AND archived = 1)`
          : 'NULL WHERE trashOrder IS NOT NULL'
      } AND id = ?2 AND NOT EXISTS (SELECT 1 FROM sync_groups
          WHERE groupId = repayments.spaceId AND readOnly IS NOT NULL)`,
      [Date.now(), id],
    );
    if (!changes) return undefined;
    const [group] = await transaction.all<{ id: string; groupName: string }>(
      `SELECT g.id, g.name AS groupName FROM repayments r JOIN groups g ON g.id = r.spaceId
       WHERE r.id = ?`,
      [id],
    );
    if (!trashed) await clearListFilter(transaction, group.id);
    return group;
  });
  if (group)
    notifyExpensesChanged(database, undefined, trashed ? undefined : id);
  return group;
}

/**
 * Before the expenses that `doomed` selects (a condition on `expenses`, with `parameters`) are
 * deleted for good: the repayments placed after one of them are placed after the expense added
 * last before it that stays, so they keep their place within their day (LEDGER-350.2).
 * `repayments` narrows which repayments, by a condition on `repayments`.
 */
export async function keepRepaymentPlaces(
  transaction: SqlExecutor,
  doomed: string,
  parameters: readonly (string | number)[],
  repayments = 'true',
) {
  const gone = `(SELECT id FROM expenses WHERE ${doomed})`;
  await transaction.run(
    `UPDATE repayments SET addedAfter = (
       SELECT kept.id FROM expenses AS kept, expenses AS anchor
       WHERE anchor.id = repayments.addedAfter AND kept.rowid < anchor.rowid
         AND kept.id NOT IN ${gone}
       ORDER BY kept.rowid DESC LIMIT 1)
     WHERE addedAfter IN ${gone} AND ${repayments}`,
    [...parameters],
  );
}

/** A repayment as a screen shows it (LEDGER-350.2). */
export interface RepaymentRow extends Repayment {
  /** The members' names as they are now, or the ID that is no member's, and whose members they are. */
  payerName: string;
  payerUserId: string | null;
  receiverName: string;
  receiverUserId: string | null;
  /** When this phone last wrote it, which is its time under Recently Edited. */
  changedAt: number;
  /** Larger for one recorded later. */
  addedOrder: number;
  /** The `addedOrder` of the expense last added before it; 0 when there was none or it is gone. */
  addedAfter: number;
  /** Its place in its group's trash, larger for one moved there later; null out of the trash. */
  trashOrder: number | null;
}

function readRows<Row extends RepaymentRow = RepaymentRow>(
  database: SqlExecutor,
  where: string,
  parameters: readonly (string | null)[],
  more = '',
): Promise<Row[]> {
  const member = (id: string) =>
    `LEFT JOIN group_members AS ${id} ON ${id}.id = r.${id} AND ${id}.groupId = r.spaceId`;
  return database.all<Row>(
    `SELECT ${COLUMNS}, r.trashOrder, COALESCE(r.changedAt, r.recordedAt) AS changedAt,
       r.rowid AS addedOrder, COALESCE(a.rowid, 0) AS addedAfter,
       COALESCE(payer.name, r.payer) AS payerName, payer.userId AS payerUserId,
       COALESCE(receiver.name, r.receiver) AS receiverName, receiver.userId AS receiverUserId
       ${more}
     FROM repayments AS r LEFT JOIN expenses AS a ON a.id = r.addedAfter
     ${member('payer')} ${member('receiver')}
     WHERE ${where}`,
    [...parameters],
  );
}

/**
 * The group's repayments out of the trash dated in `dates`, or on any date.
 * ponytail: all of them in one read, not a page at a time as the cards are; page them with
 * the cards if a group ever records thousands.
 */
export function readRepaymentRows(
  database: SqlExecutor,
  groupId: string,
  dates: Dates | undefined,
): Promise<RepaymentRow[]> {
  return readRows(
    database,
    'r.spaceId = ?1 AND r.trashOrder IS NULL AND (?2 IS NULL OR r.date BETWEEN ?2 AND ?3)',
    [groupId, dates?.from ?? null, dates?.to ?? null],
  );
}

/** The group's repayments in the trash (LEDGER-379.1). */
export function readDeletedRepayments(
  database: SqlExecutor,
  groupId: string,
): Promise<RepaymentRow[]> {
  return readRows(database, 'r.spaceId = ?1 AND r.trashOrder IS NOT NULL', [
    groupId,
  ]);
}

/** A repayment with what its details say of its group (LEDGER-371.1, LEDGER-376.1). */
export interface RepaymentDetails extends RepaymentRow {
  groupName: string;
  /** 1 for an archived group. */
  archived: number;
  /** Set for a read-only copy. */
  readOnly: string | null;
}

/** The repayment with the ID, in the trash or out of it, if this phone has it. */
export async function readRepayment(
  database: SqlExecutor,
  id: string,
): Promise<RepaymentDetails | undefined> {
  const [row] = await readRows<RepaymentDetails>(
    database,
    'r.id = ?1',
    [id],
    `, (SELECT name FROM groups WHERE id = r.spaceId) AS groupName,
       (SELECT archived FROM groups WHERE id = r.spaceId) AS archived,
       (SELECT readOnly FROM sync_groups WHERE groupId = r.spaceId) AS readOnly`,
  );
  return row;
}

/** What an item of a group's list is ordered by: a card's expense or a repayment row. */
type Listed =
  | RepaymentRow
  | {
      date: string;
      amountMinor: number;
      currency: string;
      addedOrder: number;
      changedAt: number | null;
    };

export const isRepayment = (item: object): item is RepaymentRow =>
  'receiver' in item;

function sortKey(item: Listed) {
  const repayment = isRepayment(item);
  return {
    date: item.date,
    // When it was saved: a repayment right after the expense last added before it, and after
    // the repayments saved before it.
    saved: repayment
      ? [item.addedAfter, 1, item.addedOrder]
      : [item.addedOrder, 0, 0],
    edited: item.changedAt ?? -Infinity,
    // In the currency's whole units, as the cards' order divides it.
    units: item.amountMinor / 10 ** (currencyDecimals(item.currency) ?? 0),
  };
}

/** Negative when `a` comes before `b` in `order`, as the cards' own order has it (LEDGER-121.1). */
function compare(
  a: ReturnType<typeof sortKey>,
  b: ReturnType<typeof sortKey>,
  order: ListOrder,
) {
  const later =
    b.saved[0] - a.saved[0] ||
    b.saved[1] - a.saved[1] ||
    b.saved[2] - a.saved[2];
  const newest = (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) || later;
  switch (order) {
    case 'newest':
      return newest;
    case 'oldest':
      return -newest;
    case 'edited':
      // Two with no time compare as NaN, which is no difference.
      return b.edited - a.edited || later;
    case 'highest':
      return b.units - a.units || newest;
    case 'lowest':
      return a.units - b.units || newest;
  }
}

/**
 * `cards`, which are in `order`, with each of `repayments` where that order puts it among them
 * (LEDGER-350.2). While more cards are still to be read (`complete` false), the repayments that
 * come after the last card read wait for them.
 */
export function withRepayments<Card extends Exclude<Listed, RepaymentRow>>(
  cards: readonly Card[],
  repayments: readonly RepaymentRow[],
  order: ListOrder,
  complete: boolean,
): (Card | RepaymentRow)[] {
  const rows = repayments
    .map((row) => ({ row, key: sortKey(row) }))
    .sort((a, b) => compare(a.key, b.key, order));
  const merged: (Card | RepaymentRow)[] = [];
  let next = 0;
  for (const card of cards) {
    const key = sortKey(card);
    while (next < rows.length && compare(rows[next].key, key, order) < 0)
      merged.push(rows[next++].row);
    merged.push(card);
  }
  if (complete) merged.push(...rows.slice(next).map(({ row }) => row));
  return merged;
}
