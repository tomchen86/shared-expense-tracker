import {
  currencyDecimals,
  sameSyncUnitValue,
  type SyncRecord,
  type SyncRepaymentMoney,
  type SyncUnits,
} from '@shared-expense/domain';
import type { GroupMember } from '../groups';
import { apiUrl } from '../sharing/api-address';
import { createUuid, type Database, type SqlExecutor } from '../storage';
import { forgetOverriddenRepaymentMoney } from '../sync/own-repayment-money';
import {
  changedUnits,
  readUnsentRecords,
  sharedGroup,
  writeLocalChange,
  type UnitBaseline,
} from '../sync/records';
import { moneyWriter, moneyWriterSql } from '../sync/roster';
import { storedJson } from '../sync/stored-json';
import {
  ArchivedExpenseError,
  ReadOnlyCopyError,
  notifyExpensesChanged,
} from './expenses';
import { revealPlacedRepayment } from './list-filter-storage';
import type { Dates } from './list-period';
import type { ListOrder } from './list-order';
import {
  amountPaid,
  isPendingPayment,
  type PendingPayment,
} from './pending-payments';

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

/** What Edit Repayment's form holds of a repayment. */
export type RepaymentValues = Pick<
  Repayment,
  'date' | 'amountMinor' | 'currency' | 'payer' | 'receiver'
>;

/** The units a repayment's sync record holds, each with its stamp. */
export type RepaymentUnits = Extract<
  SyncRecord,
  { type: 'repayment' }
>['units'];

/** A repayment's money unit (SYNC-380.1): the payer is who paid, the receiver who received. */
export const repaymentMoney = ({
  amountMinor,
  currency,
  payer,
  receiver,
}: Omit<RepaymentValues, 'date'>): SyncRepaymentMoney => ({
  amountMinor,
  currency,
  payer,
  receiver,
});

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

/**
 * Whether the row of `table`, an expense or a repayment, can take Use Mine at this moment: out
 * of the trash, in a group that is neither archived nor a read-only copy (SYNC-441.1).
 */
export const takesUseMine = (table: 'expenses' | 'repayments') =>
  `${table}.trashOrder IS NULL
   AND NOT EXISTS (SELECT 1 FROM groups WHERE id = ${table}.spaceId AND archived = 1)
   AND NOT EXISTS (SELECT 1 FROM sync_groups
     WHERE groupId = ${table}.spaceId AND readOnly IS NOT NULL)`;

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
 * Stores a new repayment of a group (LEDGER-344.1), and for a shared ledger writes its first
 * event in the same transaction: its three units, none with a base (SYNC-421.1). A group that
 * is not shared keeps it on this phone, with no event and no record (LEDGER-354.4). Throws
 * ReadOnlyCopyError for a read-only copy, also an archived one, and ArchivedExpenseError for an
 * archived group (LEDGER-349.1). The group's screen then shows its row: its filter is removed,
 * and its period moves as for a placed expense (LEDGER-352.1).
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
    const group = await sharedGroup(transaction, spaceId);
    if (group)
      await writeLocalChange(transaction, group, 'repayment', id, {
        date,
        money: repaymentMoney(repayment),
        trashed: false,
      });
    await revealPlacedRepayment(transaction, spaceId);
    return id;
  });
  notifyExpensesChanged(database, undefined, id);
}

/**
 * What a repayment was when its form opened: its values, and the units its sync record held
 * then, if it had one (SYNC-422.1).
 */
export interface OpenedRepayment {
  values: RepaymentValues;
  units?: RepaymentUnits;
}

/**
 * Stores an edit of a repayment, under its ID and in its group (LEDGER-374.2): the units among
 * the date and the money, which is who paid and received, the amount and the currency, that
 * differ from `opened`, the repayment as its form opened with it. The others stay as they are
 * stored, whatever was applied meanwhile, and so does whether it is in the trash
 * (LEDGER-390.1). For a shared ledger the same transaction writes one event with those units,
 * each on top of the stamp it had in `opened`, or with no base where it had none (SYNC-422.1).
 * A save that changes nothing writes nothing. Its place within its day stays, and the group's
 * screen keeps its period and its filter. Throws as saveRepayment does for a read-only copy
 * and an archived group (LEDGER-376.1), and when there is no such repayment.
 */
export async function updateRepayment(
  database: Database,
  id: string,
  values: RepaymentValues,
  opened: OpenedRepayment,
): Promise<void> {
  await database.transaction(async (transaction) => {
    const [stored] = await transaction.all<Repayment>(
      `SELECT ${COLUMNS} FROM repayments AS r WHERE r.id = ?`,
      [id],
    );
    if (!stored) throw new Error('Repayment not found');
    await checkGroupOpen(transaction, stored.spaceId);
    const group = await sharedGroup(transaction, stored.spaceId);
    const since: UnitBaseline<Omit<SyncUnits['repayment'], 'trashed'>> = {
      date: { value: opened.values.date, stamp: opened.units?.date?.stamp },
      money: {
        value: repaymentMoney(opened.values),
        stamp: opened.units?.money?.stamp,
      },
    };
    const units = { date: values.date, money: repaymentMoney(values) };
    const changed = changedUnits(units, since);
    const { date } = 'date' in changed ? values : stored;
    const money = 'money' in changed ? values : stored;
    // Nothing is written, the time of its last change neither, when no unit changed.
    if (Object.keys(changed).length > 0)
      await transaction.run(
        `UPDATE repayments SET date = ?1, amountMinor = ?2, currency = ?3, payer = ?4,
           receiver = ?5, changedAt = ?6 WHERE id = ?7`,
        [
          date,
          money.amountMinor,
          money.currency,
          money.payer,
          money.receiver,
          Date.now(),
          id,
        ],
      );
    if (group)
      await writeLocalChange(transaction, group, 'repayment', id, units, since);
  });
  notifyExpensesChanged(database);
}

/**
 * Moves a repayment to its group's trash or back (LEDGER-377.1, LEDGER-381.1): the name its
 * group has now, or undefined when nothing changed. For a shared ledger the same transaction
 * writes one event that changes only whether it is in the trash, on top of the stamp that unit
 * has, or with no base while its record has no such unit (SYNC-423.1). A repayment of an
 * archived group stays out of the trash, and one of a read-only copy stays where it is
 * (LEDGER-376.1). A restored one shows on its group's screen as a new one does: the screen's
 * filter is removed and its period moves (LEDGER-352.1).
 */
export async function setRepaymentTrashed(
  database: Database,
  id: string,
  trashed: boolean,
): Promise<{ groupName: string } | undefined> {
  const group = await database.transaction(async (transaction) => {
    const { changes } = await transaction.run(
      `UPDATE repayments SET changedAt = ?1, deletionSeen = 0, trashOrder = ${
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
    const shared = await sharedGroup(transaction, group.id);
    if (shared)
      await writeLocalChange(transaction, shared, 'repayment', id, { trashed });
    if (!trashed) await revealPlacedRepayment(transaction, group.id);
    return group;
  });
  if (group)
    notifyExpensesChanged(database, undefined, trashed ? undefined : id);
  return group;
}

/**
 * Keep Current on a repayment that needs review: it stays as it is and no event is written.
 * The phone forgets its own money change of the repayment, and the mark with it (SYNC-425.1).
 */
export async function keepCurrentRepaymentMoney(
  database: Database,
  id: string,
) {
  await database.transaction((transaction) =>
    forgetOverriddenRepaymentMoney(transaction, id),
  );
  notifyExpensesChanged(database);
}

/**
 * Use Mine on a repayment that needs review: sets its money back to the user's own as one more
 * change of the repayment, written as an event on top of the money it replaces (SYNC-425.1).
 * Its date and whether it is in the trash stay. Saves nothing, and forgets nothing, once it has
 * been settled or can no longer take Use Mine (SYNC-441.1).
 */
export async function restoreOwnRepaymentMoney(database: Database, id: string) {
  await database.transaction(async (transaction) => {
    // None once it is settled. Only a repayment of a shared ledger has an own money change.
    const marked = await transaction.all<{ spaceId: string; money: string }>(
      `SELECT spaceId, ownMoney AS money FROM repayments
       WHERE id = ? AND overridden = 1 AND ${takesUseMine('repayments')}`,
      [id],
    );
    for (const { spaceId, money } of marked) {
      const yours = JSON.parse(money) as SyncRepaymentMoney;
      const group = (await sharedGroup(transaction, spaceId))!;
      await transaction.run(
        `UPDATE repayments SET amountMinor = ?, currency = ?, payer = ?, receiver = ?,
           changedAt = ? WHERE id = ?`,
        [
          yours.amountMinor,
          yours.currency,
          yours.payer,
          yours.receiver,
          Date.now(),
          id,
        ],
      );
      await writeLocalChange(transaction, group, 'repayment', id, {
        money: yours,
      });
    }
  });
  notifyExpensesChanged(database);
}

/**
 * Before the expenses that `doomed` selects (a condition on `expenses`, with `parameters`) are
 * deleted for good: the repayments placed after one of them are placed after the expense added
 * last before it that stays, so they keep their place within their day (LEDGER-350.3).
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

/**
 * Before a snapshot replaces the read-only copy `groupId`: for each of its repayments, the
 * group's expenses saved before it, the last first, the trash's too (LEDGER-393.1). Other
 * spaces' expenses do not count. placeKeptRepayments places them once the snapshot is in.
 */
export const readKeptRepaymentPlaces = (tx: SqlExecutor, groupId: string) =>
  tx.all<{ id: string; before: string }>(
    `SELECT r.id, (SELECT json_group_array(e.id ORDER BY e.rowid DESC) FROM expenses e
       WHERE e.spaceId = r.spaceId
         AND e.rowid <= COALESCE((SELECT rowid FROM expenses WHERE id = r.addedAfter), 0)
     ) AS before
     FROM repayments r WHERE r.spaceId = ?`,
    [groupId],
  );

/**
 * Once the snapshot is in, places each kept repayment right after the first of its expenses
 * from readKeptRepaymentPlaces that the group holds now; with none, before all of the
 * group's expenses (LEDGER-393.1).
 */
export async function placeKeptRepayments(
  tx: SqlExecutor,
  groupId: string,
  places: Awaited<ReturnType<typeof readKeptRepaymentPlaces>>,
) {
  for (const { id, before } of places)
    await tx.run(
      `UPDATE repayments SET addedAfter = (
         SELECT e.id FROM json_each(?2) AS j JOIN expenses AS e
           ON e.id = j.value AND e.spaceId = ?3
         ORDER BY j.key LIMIT 1)
       WHERE id = ?1 AND spaceId = ?3`,
      [id, before, groupId],
    );
}

/** Who paid and who received, as a screen names them. */
export interface RepaymentPeople {
  /** The members' names as they are now, or the ID that is no member's (LEDGER-389.1), and whose members they are. */
  payerName: string;
  payerUserId: string | null;
  receiverName: string;
  receiverUserId: string | null;
}

/** A repayment as a screen shows it (LEDGER-350.3). */
export interface RepaymentRow extends Repayment, RepaymentPeople {
  /** When this phone last wrote it, which is its time under Recently Edited. */
  changedAt: number;
  /** Larger for one recorded later. */
  addedOrder: number;
  /** The `addedOrder` of the expense last added before it; 0 when there was none or it is gone. */
  addedAfter: number;
  /** Its place in its group's trash, larger for one moved there later; null out of the trash. */
  trashOrder: number | null;
  /** Whether an event of this phone that changes it is not uploaded yet (LEDGER-388.1). */
  unsent: boolean;
  /**
   * The money the user entered, while the repayment needs review (SYNC-424.2): it is marked as
   * overridden, it is out of the trash, its group is no read-only copy, and the money it
   * holds now is not the user's.
   */
  yours?: SyncRepaymentMoney & RepaymentPeople;
}

/** A repayment's row as the database gives it. */
type StoredRow<Row> = Omit<Row, 'unsent' | 'yours'> & {
  /** The own money change of a marked repayment as stored, or null. */
  overriddenMoney: string | null;
  /** The group's members by ID, as JSON, for a marked repayment: who paid and received in the own money change are named as the row names them. */
  members: string | null;
};

async function readRows<Row extends RepaymentRow = RepaymentRow>(
  database: SqlExecutor,
  where: string,
  parameters: readonly (string | null)[],
  more = '',
): Promise<Row[]> {
  const member = (name: string) =>
    `LEFT JOIN group_members AS ${name} ON ${name}.id = r.${name} AND ${name}.groupId = r.spaceId`;
  // As an expense's card has it (listExpensesForCards): not in a build that names no API,
  // and not for a read-only copy.
  const unsent = apiUrl()
    ? await readUnsentRecords(database, 'repayment')
    : () => false;
  const rows = await database.all<StoredRow<Row>>(
    `SELECT ${COLUMNS}, r.trashOrder, COALESCE(r.changedAt, r.recordedAt) AS changedAt,
       r.rowid AS addedOrder, COALESCE(a.rowid, 0) AS addedAfter,
       COALESCE(payer.name, r.payer) AS payerName, payer.userId AS payerUserId,
       COALESCE(receiver.name, r.receiver) AS receiverName, receiver.userId AS receiverUserId,
       CASE WHEN r.overridden = 1 AND r.trashOrder IS NULL AND NOT EXISTS (
         SELECT 1 FROM sync_groups WHERE groupId = r.spaceId AND readOnly IS NOT NULL)
       THEN r.ownMoney END AS overriddenMoney,
       CASE WHEN r.overridden = 1 THEN (
         SELECT json_group_object(id, json_object('name', name, 'userId', userId))
         FROM group_members WHERE groupId = r.spaceId) END AS members
       ${more}
     FROM repayments AS r LEFT JOIN expenses AS a ON a.id = r.addedAfter
     ${member('payer')} ${member('receiver')}
     WHERE ${where} ORDER BY r.rowid`,
    [...parameters],
  );
  return rows.map(({ overriddenMoney, members, ...row }) => {
    const mine =
      overriddenMoney === null
        ? undefined
        : (JSON.parse(overriddenMoney) as SyncRepaymentMoney);
    // It needs review while the money it holds now is not the user's.
    const toReview =
      mine && !sameSyncUnitValue('money', repaymentMoney(row), mine);
    // The member with the ID, or the ID as the name of one the group does not have.
    const person = (id: string) => ({
      name: id,
      userId: null,
      ...(storedJson(members, id) as object),
    });
    return {
      ...row,
      unsent: unsent(row.spaceId, row.id),
      ...(toReview && {
        yours: {
          ...mine,
          payerName: person(mine.payer).name,
          payerUserId: person(mine.payer).userId,
          receiverName: person(mine.receiver).name,
          receiverUserId: person(mine.receiver).userId,
        },
      }),
    } as unknown as Row;
  });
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

/** Every repayment the group has stored, those in the trash too, in the order they were saved. */
export function readStoredRepayments(
  database: SqlExecutor,
  groupId: string,
): Promise<RepaymentRow[]> {
  return readRows(database, 'r.spaceId = ?1', [groupId]);
}

/** A repayment with what its details say of its group (LEDGER-371.1, LEDGER-376.1). */
export interface RepaymentDetails extends RepaymentRow {
  groupName: string;
  /** 1 for an archived group. */
  archived: number;
  /** Set for a read-only copy. */
  readOnly: string | null;
  /** The units its sync record holds, read with it: a save bases on their stamps (SYNC-422.1). */
  units?: RepaymentUnits;
  /** The member whose phone wrote the money a marked repayment holds now, if its group has one (LEDGER-415.1). */
  changedBy?: GroupMember;
}

/** The repayment with the ID, in the trash or out of it, if this phone has it. */
export async function readRepayment(
  database: SqlExecutor,
  id: string,
): Promise<RepaymentDetails | undefined> {
  const [row] = await readRows<
    RepaymentDetails & { record: string | null; moneyWriters: string | null }
  >(
    database,
    'r.id = ?1',
    [id],
    `, (SELECT name FROM groups WHERE id = r.spaceId) AS groupName,
       (SELECT archived FROM groups WHERE id = r.spaceId) AS archived,
       (SELECT readOnly FROM sync_groups WHERE groupId = r.spaceId) AS readOnly,
       (SELECT record FROM sync_records
        WHERE groupId = r.spaceId AND type = 'repayment' AND id = r.id) AS record,
       CASE WHEN r.overridden = 1
         THEN ${moneyWriterSql('r.spaceId')} END AS moneyWriters`,
  );
  if (!row) return undefined;
  const { record, moneyWriters, ...stored } = row;
  const changedBy = moneyWriter(record, moneyWriters);
  const details = changedBy === undefined ? stored : { ...stored, changedBy };
  return record === null
    ? details
    : {
        ...details,
        units: (JSON.parse(record) as { units: RepaymentUnits }).units,
      };
}

/** What a list has among its cards: a group's repayments, the expense list's pending payments. */
export type RowAmongCards = RepaymentRow | PendingPayment;

/** What a card is ordered by. */
interface ListedCard {
  date: string;
  amountMinor: number;
  currency: string;
  addedOrder: number;
  changedAt: number | null;
}

export const isRepayment = (item: object): item is RepaymentRow =>
  'receiver' in item;

/** In the currency's whole units, as the cards' order divides it. */
const inUnits = (amountMinor: number, currency: string) =>
  amountMinor / 10 ** (currencyDecimals(currency) ?? 0);

interface SortKey {
  date: string;
  saved: [number, number, number];
  edited: number;
  /** Left out for a payment whose amount is not told. */
  units?: number;
}

/** Where a pending payment stands: before every card of its day (LEDGER-717.1). */
function paymentKey(payment: PendingPayment): SortKey {
  const amount = amountPaid(payment);
  return {
    date: payment.date,
    saved: [Infinity, payment.arrivedAt, -payment.arrivedOrder],
    edited: payment.arrivedAt,
    units: amount && inUnits(amount.amountMinor, amount.currency),
  };
}

function sortKey(
  item: RowAmongCards | ListedCard,
  cardAmount?: number,
): SortKey {
  if (isPendingPayment(item)) return paymentKey(item);
  const repayment = isRepayment(item);
  return {
    date: item.date,
    // When it was saved: a repayment right after the expense last added before it, and after
    // the repayments saved before it.
    saved: repayment
      ? [item.addedAfter, 1, item.addedOrder]
      : [item.addedOrder, 0, 0],
    edited: item.changedAt ?? -Infinity,
    units: inUnits(cardAmount ?? item.amountMinor, item.currency),
  };
}

/** Negative when `a` comes before `b` in `order`, as the cards' own order has it (LEDGER-121.1). */
function compare(a: SortKey, b: SortKey, order: ListOrder) {
  const later =
    b.saved[0] - a.saved[0] ||
    b.saved[1] - a.saved[1] ||
    b.saved[2] - a.saved[2];
  const newest = (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) || later;
  const untold = Number(a.units === undefined) - Number(b.units === undefined);
  switch (order) {
    case 'newest':
      return newest;
    case 'oldest':
      return -newest;
    case 'edited':
      // Two with no time compare as NaN, which is no difference.
      return b.edited - a.edited || later;
    case 'highest':
      return untold || b.units! - a.units! || newest;
    case 'lowest':
      return untold || a.units! - b.units! || newest;
  }
}

/**
 * `cards`, which are in `order`, with each of `listRows` where that order puts it among them
 * (LEDGER-350.3, LEDGER-717.1). While more cards are still to be read (`complete` false), the rows
 * that come after the last card read wait for them. `cardAmount` is what a card shows when that is
 * not the whole amount.
 */
export function withRows<Card extends ListedCard, Row extends RowAmongCards>(
  cards: readonly Card[],
  listRows: readonly Row[],
  order: ListOrder,
  complete: boolean,
  cardAmount?: (card: Card) => number,
): (Card | Row)[] {
  const rows = listRows
    .map((row) => ({ row, key: sortKey(row) }))
    .sort((a, b) => compare(a.key, b.key, order));
  const merged: (Card | Row)[] = [];
  let next = 0;
  for (const card of cards) {
    const key = sortKey(card, cardAmount?.(card));
    while (next < rows.length && compare(rows[next].key, key, order) < 0)
      merged.push(rows[next++].row);
    merged.push(card);
  }
  if (complete) merged.push(...rows.slice(next).map(({ row }) => row));
  return merged;
}
