import { currencyDecimals, isLocalDate } from '@shared-expense/domain';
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

/** Every stored repayment, or those of the group `spaceId`, in the order they were saved. */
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
 * Stores a new repayment of a group, on this phone only: no sync event and no sync record
 * (LEDGER-344.1, LEDGER-354.1). Throws ReadOnlyCopyError for a read-only copy, also an archived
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
    const [group] = await transaction.all<{
      archived: number;
      readOnly: string | null;
    }>(
      `SELECT g.archived, s.readOnly FROM groups g
       LEFT JOIN sync_groups s ON s.groupId = g.id WHERE g.id = ?`,
      [spaceId],
    );
    if (!group) throw new Error('Group not found');
    if (group.readOnly) throw new ReadOnlyCopyError();
    if (group.archived) throw new ArchivedExpenseError();
    // The table checks the amount and that the two differ.
    if (currencyDecimals(currency) === undefined || !isLocalDate(date))
      throw new Error('Invalid repayment');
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

/** A repayment as a group's screen lists it (LEDGER-350.1). */
export interface RepaymentRow extends Repayment {
  /** The members' names as they are now, and whose members they are; null for an ID that is no member's. */
  payerName: string | null;
  payerUserId: string | null;
  receiverName: string | null;
  receiverUserId: string | null;
  /** When it was saved, which is its time under Recently Edited. */
  recordedAt: number;
  /** Larger for one saved later. */
  addedOrder: number;
  /** The `addedOrder` of the expense last added before it; 0 when there was none or it is gone. */
  addedAfter: number;
}

/**
 * The group's repayments dated in `dates`, or on any date.
 * ponytail: all of them in one read, not a page at a time as the cards are; page them with
 * the cards if a group ever records thousands.
 */
export function readRepaymentRows(
  database: SqlExecutor,
  groupId: string,
  dates: Dates | undefined,
): Promise<RepaymentRow[]> {
  const member = (id: string) =>
    `LEFT JOIN group_members AS ${id} ON ${id}.id = r.${id} AND ${id}.groupId = r.spaceId`;
  return database.all<RepaymentRow>(
    `SELECT ${COLUMNS}, r.recordedAt, r.rowid AS addedOrder, COALESCE(a.rowid, 0) AS addedAfter,
       payer.name AS payerName, payer.userId AS payerUserId,
       receiver.name AS receiverName, receiver.userId AS receiverUserId
     FROM repayments AS r LEFT JOIN expenses AS a ON a.id = r.addedAfter
     ${member('payer')} ${member('receiver')}
     WHERE r.spaceId = ?1 AND (?2 IS NULL OR r.date BETWEEN ?2 AND ?3)`,
    [groupId, dates?.from ?? null, dates?.to ?? null],
  );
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
    edited: (repayment ? item.recordedAt : item.changedAt) ?? -Infinity,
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
 * (LEDGER-350.1). While more cards are still to be read (`complete` false), the repayments that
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
