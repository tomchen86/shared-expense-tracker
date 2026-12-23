import {
  sameSyncUnitValue,
  syncRecordValues,
  type SyncRecord,
} from '@shared-expense/domain';
import { resolveExpenseCategory } from '../categories/repository';
import type { SqlExecutor } from '../storage';
import {
  changedUnits,
  moneyWithSplit,
  moneyWithoutSplit,
  storedExpenseUnits,
} from '../sync/records';
import { storedJson } from '../sync/stored-json';
import {
  keptStoreStamp,
  readWay,
  recordExpenseChanges,
  splitOfWay,
  writeExpenseRows,
  syncStore,
  writeStore,
  type Store,
} from './expenses';
import { NEXT_TRASH_ORDER, keepRepaymentPlaces } from './repayments';
import { deleteSplit } from './split';

/** A category has arrived. Each waiting expense gets its own saved label and color back. */
export async function restoreMergedExpenseCategories(
  tx: SqlExecutor,
  groupId: string,
  categoryId: string,
  eventMs: number | null,
) {
  // The statement cannot read what a record holds as the rest of the phone does
  // (storedJson), so it reads each expense of the group in another category, with its record.
  const elsewhere = await tx.all<{ id: string; record: string }>(
    `SELECT e.id, s.record FROM expenses AS e JOIN sync_records AS s
       ON s.groupId = e.spaceId AND s.type = 'expense' AND s.id = e.id
     WHERE e.spaceId = ? AND e.categoryId <> ?`,
    [groupId, categoryId],
  );
  const saved = (record: string, field: string) =>
    storedJson(record, 'units', 'category', 'value', field) as string;
  const restored = elsewhere.filter(
    ({ record }) => saved(record, 'id') === categoryId,
  );
  for (const { id, record } of restored)
    await tx.run(
      'UPDATE expenses SET categoryId = ?, categoryName = ?, categoryColor = ? WHERE id = ?',
      [categoryId, saved(record, 'name'), saved(record, 'color'), id],
    );
  await recordExpenseChanges(
    tx,
    restored.map(({ id }) => id),
    eventMs,
  );
}

/**
 * The expense stores `store`, or no store, unless it keeps a stamp for its own store, which
 * SYNC-411.4 settles instead (SYNC-390.4). It counts as an edit at `eventMs`. Returns
 * whether it stored it: not when it holds that store already, which leaves the time it was
 * last edited alone.
 */
export async function takeStore(
  tx: SqlExecutor,
  id: string,
  store: Store | null,
  eventMs: number | null,
  keptStampToo = false,
) {
  const value = syncStore(store);
  const [row] = await tx.all<{ storeStamp: string | null; holds: number }>(
    `SELECT storeStamp, storeName IS ?2 AND storeAddress IS ?3 AND storeLatitude IS ?4
       AND storeLongitude IS ?5 AND storeShortAddress IS ?6 AS holds
     FROM expenses WHERE id = ?1`,
    [
      id,
      value?.name ?? null,
      value?.address ?? null,
      value?.latitude ?? null,
      value?.longitude ?? null,
      value?.shortAddress ?? null,
    ],
  );
  if (!row || row.holds || (!keptStampToo && keptStoreStamp(row.storeStamp)))
    return false;
  await writeStore(tx, id, store);
  await recordExpenseChanges(tx, [id], eventMs);
  return true;
}

/**
 * Stores the merged record as the group's expense. `eventMs` is when the expense was last
 * edited once this changes it; with `byUnit`, an expense the phone already stores takes the
 * latest stamp among the units that changed it instead, as a snapshot's import does
 * (SYNC-127.4). Returns whether the merge changed the expense that screens read.
 */
export async function applyMergedExpense(
  tx: SqlExecutor,
  groupId: string,
  record: Extract<SyncRecord, { type: 'expense' }>,
  previous: SyncRecord | undefined,
  eventMs: number | null,
  byUnit = false,
): Promise<boolean> {
  const { id } = record;
  const values = syncRecordValues(record);
  if (!values) {
    await keepRepaymentPlaces(tx, 'id = ?1 AND spaceId = ?2', [id, groupId]);
    // Payments, shares and this phone's own money change cascade with the expense.
    const { changes } = await tx.run(
      'DELETE FROM expenses WHERE id = ? AND spaceId = ?',
      [id, groupId],
    );
    return changes > 0;
  }
  // The store goes to the stored expense when the merge gave its unit another value, or its
  // first one: a store the expense holds while its record has none gives way to it, also to
  // "no store" (SYNC-390.4, SYNC-411.4).
  const store = values.store ?? null;
  const storeChanged =
    previous?.type !== 'expense' ||
    (previous.units.store
      ? !sameSyncUnitValue('store', store, previous.units.store.value)
      : record.units.store !== undefined);
  const money = moneyWithoutSplit(values.money);
  const shown: Record<string, unknown> = { ...values, money };
  delete shown.store;
  const changed = Object.keys(
    changedUnits(
      shown,
      previous?.type === 'expense' ? storedExpenseUnits(previous.units) : {},
    ),
  );
  // Another value of the money unit, if only another split, is no longer the money the
  // stored way was saved for: the way is now the one this money gives (LEDGER-288.3). The
  // way is part of the stored expense, so money that differs only in its split changes
  // the expense when it gives another way, and leaves it and the time it was last edited
  // as they are when it does not, as with a split this app does not write (SYNC-391.2).
  const held = previous?.type === 'expense' && previous.units.money?.value;
  if (held && !sameSyncUnitValue('money', values.money, held)) {
    const splitOnly = !changed.includes('money');
    const before = splitOnly ? await readWay(tx, id, held) : undefined;
    await deleteSplit(tx, id);
    const after = splitOnly ? await readWay(tx, id, values.money) : undefined;
    // Equally and no way are written as the same money, and are two ways.
    if (
      before?.way !== after?.way ||
      !sameSyncUnitValue(
        'money',
        moneyWithSplit(money, splitOfWay(money, before)),
        moneyWithSplit(money, splitOfWay(money, after)),
      )
    )
      changed.push('money');
  }
  /** When the expense was last edited, once the units named changed it. */
  const editedAt = (units: string[]) =>
    byUnit
      ? Math.max(
          ...units.map(
            (unit) => record.units[unit as keyof typeof record.units]!.stamp.ms,
          ),
        )
      : eventMs;
  let wrote = false;
  if (changed.length > 0) {
    const category = await resolveExpenseCategory(tx, groupId, values.category);
    const [existing] = await tx.all<{
      trashOrder: number | null;
      sameCategory: number;
    }>(
      `SELECT trashOrder, (categoryId = ? AND categoryName = ? AND categoryColor = ?) AS sameCategory
       FROM expenses WHERE id = ? AND spaceId = ?`,
      [category.id, category.name, category.color, id, groupId],
    );
    // Two missing categories both resolve to the same stored Uncategorized assignment.
    const edited = existing?.sameCategory
      ? changed.filter((unit) => unit !== 'category')
      : changed;
    wrote = edited.length > 0;
    if (wrote) {
      let trashOrder: number | null | undefined = existing?.trashOrder;
      if (!values.trashed) trashOrder = undefined;
      else if (trashOrder == null) {
        const [next] = await tx.all<{ trashOrder: number }>(
          `SELECT ${NEXT_TRASH_ORDER} AS trashOrder`,
        );
        trashOrder = next.trashOrder;
      }
      await writeExpenseRows(
        tx,
        {
          id,
          spaceId: groupId,
          title: values.title,
          date: values.date,
          note: values.note ?? undefined,
          category,
          ...money,
          trashOrder,
        },
        !!existing,
        existing ? editedAt(edited) : eventMs,
      );
      // A new expense stores its store unit's value, whenever that arrived (SYNC-390.4).
      if (!existing) {
        await writeStore(tx, id, store);
        return true;
      }
    }
  }
  const took =
    storeChanged &&
    (await takeStore(
      tx,
      id,
      store,
      record.units.store ? editedAt(['store']) : eventMs,
    ));
  return took || wrote;
}
