import {
  sameSyncUnitValue,
  syncRecordValues,
  type SyncRecord,
} from '@shared-expense/domain';
import { resolveExpenseCategory } from '../categories/repository';
import type { SqlExecutor } from '../storage';
import {
  changedUnits,
  moneyWithoutSplit,
  storedExpenseUnits,
} from '../sync/records';
import {
  forgetWay,
  keptStoreStamp,
  recordExpenseChanges,
  syncStore,
  writeExpenseRows,
  writeStore,
  type Store,
} from './expenses';
import { NEXT_TRASH_ORDER, keepRepaymentPlaces } from './repayments';

/** A category has arrived. Each waiting expense gets its own saved label and color back. */
export async function restoreMergedExpenseCategories(
  tx: SqlExecutor,
  groupId: string,
  categoryId: string,
  eventMs: number | null,
) {
  const restored = await tx.all<{ id: string }>(
    `UPDATE expenses AS e SET categoryId = ?,
       categoryName = json_extract(s.record, '$.units.category.value.name'),
       categoryColor = json_extract(s.record, '$.units.category.value.color')
     FROM sync_records AS s
     WHERE s.groupId = ? AND s.type = 'expense' AND s.id = e.id AND e.spaceId = s.groupId
       AND e.categoryId <> ? AND json_extract(s.record, '$.units.category.value.id') = ?
     RETURNING id`,
    [categoryId, groupId, categoryId, categoryId],
  );
  await recordExpenseChanges(
    tx,
    restored.map(({ id }) => id),
    eventMs,
  );
}

/**
 * The expense stores `store`, or no store, unless it keeps a stamp for its own store, which
 * SYNC-411.1 settles instead (SYNC-390.2). A store that changes counts as an edit at
 * `eventMs`. Returns whether the stored store changed.
 */
export async function takeStore(
  tx: SqlExecutor,
  id: string,
  store: Store | null,
  eventMs: number | null,
  keptStampToo = false,
) {
  const [row] = await tx.all<{
    storeStamp: string | null;
    name: string | null;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
  }>(
    `SELECT storeStamp, storeName AS name, storeAddress AS address,
       storeLatitude AS latitude, storeLongitude AS longitude FROM expenses WHERE id = ?`,
    [id],
  );
  if (!row || (!keptStampToo && keptStoreStamp(row.storeStamp))) return false;
  const same = sameSyncUnitValue(
    'store',
    syncStore(store),
    row.name === null ? null : syncStore(row as Store),
  );
  if (!same) await writeStore(tx, id, store);
  if (!same) await recordExpenseChanges(tx, [id], eventMs);
  return !same;
}

/** Returns whether the merge changed the expense that screens read. */
export async function applyMergedExpense(
  tx: SqlExecutor,
  groupId: string,
  record: Extract<SyncRecord, { type: 'expense' }>,
  previous: SyncRecord | undefined,
  eventMs: number | null,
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
  // The store goes to the stored expense when the merge gave its unit another value
  // (SYNC-390.2). The split does not: an event or a snapshot that brings only that leaves
  // the expense, and the time it was last edited, as they are.
  const store = values.store ?? null;
  const storeChanged =
    previous?.type !== 'expense' ||
    !sameSyncUnitValue('store', store, previous.units.store?.value ?? null);
  const money = moneyWithoutSplit(values.money);
  const shown: Record<string, unknown> = { ...values, money };
  delete shown.store;
  // Another value of the money unit, if only another split, is no longer the money the
  // stored way was saved for (LEDGER-288.2).
  if (
    previous?.type === 'expense' &&
    previous.units.money &&
    !sameSyncUnitValue('money', values.money, previous.units.money.value)
  )
    await forgetWay(tx, id);
  const changed = Object.keys(
    changedUnits(
      shown,
      previous?.type === 'expense' ? storedExpenseUnits(previous.units) : {},
    ),
  );
  if (changed.length === 0)
    return storeChanged && takeStore(tx, id, store, eventMs);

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
  if (
    changed.length === 1 &&
    changed[0] === 'category' &&
    existing?.sameCategory
  )
    return storeChanged && takeStore(tx, id, store, eventMs);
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
    eventMs,
  );
  // A new expense stores its store unit's value, whenever that arrived (SYNC-390.2).
  if (!existing) await writeStore(tx, id, store);
  else if (storeChanged) await takeStore(tx, id, store, eventMs);
  return true;
}
