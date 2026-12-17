import {
  categorySpelling,
  syncRecordValues,
  type SyncRecord,
} from '@shared-expense/domain';
import { moveExpensesToCategory } from '../ledger/expenses';
import { restoreMergedExpenseCategories } from '../ledger/merged-expense';
import type { SqlExecutor } from '../storage';
import type { Category } from './repository';

export async function applyMergedCategory(
  tx: SqlExecutor,
  groupId: string,
  record: Extract<SyncRecord, { type: 'category' }>,
  uncategorized: Pick<Category, 'id' | 'name' | 'color'>,
  eventMs: number | null,
) {
  const values = syncRecordValues(record);
  if (!values) {
    // Repoint expense foreign keys first. Their sync units keep the real assignment.
    await moveExpensesToCategory(
      tx,
      record.id,
      { ...uncategorized, spaceId: groupId },
      undefined,
      eventMs,
    );
    const { changes } = await tx.run(
      'DELETE FROM categories WHERE spaceId = ? AND id = ?',
      [groupId, record.id],
    );
    return changes > 0;
  }
  const { color, archived } = values;
  const name = categorySpelling(values.name);
  const template =
    typeof values.name === 'string' ? null : values.name.template;
  // The chosen icon is the merged unit's text, one the app does not offer too; a unit that
  // is null, or that the record never had, is no chosen icon (SYNC-474.2).
  const icon = values.icon ?? null;
  const [existing] = await tx.all<{
    name: string;
    nameTemplate: string | null;
    color: string;
    isArchived: number;
    icon: string | null;
  }>(
    'SELECT name, nameTemplate, color, isArchived, icon FROM categories WHERE id = ? AND spaceId = ?',
    [record.id, groupId],
  );
  if (existing) {
    if (
      name === existing.name &&
      template === existing.nameTemplate &&
      color === existing.color &&
      Number(archived) === existing.isArchived &&
      icon === existing.icon
    )
      return false;
    await tx.run(
      'UPDATE categories SET name = ?, nameTemplate = ?, color = ?, isArchived = ?, icon = ? WHERE id = ? AND spaceId = ?',
      [name, template, color, Number(archived), icon, record.id, groupId],
    );
    return true;
  }
  await tx.run(
    `INSERT INTO categories (id, spaceId, name, nameTemplate, color, isArchived, icon, position, isDefault, createdByUserId)
     SELECT ?, ?, ?, ?, ?, ?, ?, slots.next, COALESCE(s.categoryDefault, 0), s.categoryCreator
     FROM (SELECT COALESCE(MAX(position), 0) + 1 AS next FROM categories) slots
     LEFT JOIN sync_received s ON s.groupId = ? AND s.type = 'category' AND s.id = ?`,
    [
      record.id,
      groupId,
      name,
      template,
      color,
      Number(archived),
      icon,
      groupId,
      record.id,
    ],
  );
  await restoreMergedExpenseCategories(tx, groupId, record.id, eventMs);
  return true;
}
