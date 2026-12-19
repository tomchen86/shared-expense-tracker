import {
  DEFAULT_CATEGORIES,
  isCategoryTemplate,
  type CategoryTemplate,
  type SyncStamp,
} from '@shared-expense/domain';
import { createUuid, type Database, type SqlExecutor } from '../storage';
import { moveExpensesToCategory } from '../ledger/expenses';
import {
  sharedGroupToChange,
  writeLocalChange,
  writeLocalDeletion,
  type SharedGroup,
  type UnitBaseline,
} from '../sync/records';

const UNCATEGORIZED_NAME =
  DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1].name;

export interface Category {
  nameTemplate?: CategoryTemplate;
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  isUncategorized: boolean;
  isArchived: boolean;
  /** The user ID of whoever added the category. */
  createdByUserId?: string;
  /** The space the category belongs to: your personal space ID or a group ID. */
  spaceId: string;
  /**
   * The chosen icon (CATEGORIES-68.2), which may be one the app does not offer
   * (CATEGORIES-65.1). Left out when the category has none.
   */
  icon?: string;
}

/**
 * What a category form opened with of the icon, or nothing for New Category: the chosen icon
 * then, and in a shared ledger the stamp the icon unit of the category's record had then,
 * once it has the unit, which the form's choice is based on (SYNC-472.3).
 */
export interface OpenedIcon {
  icon?: string;
  iconStamp?: SyncStamp;
}

/**
 * What Edit Category opened with of the name and the color: both as they were stored then,
 * and in a shared ledger the stamps the name and color units of the category's record had
 * then, once it has them, which a changed name or color is based on (SYNC-476.2).
 */
export interface OpenedUnits {
  nameTemplate?: CategoryTemplate;
  name: string;
  color: string;
  nameStamp?: SyncStamp;
  colorStamp?: SyncStamp;
}

/** What Edit Category opened with. */
export type OpenedCategory = OpenedUnits & OpenedIcon;

interface CategoryRow {
  nameTemplate: CategoryTemplate | null;
  id: string;
  name: string;
  color: string;
  isDefault: number;
  isUncategorized: number;
  isArchived: number;
  createdByUserId: string | null;
  spaceId: string;
  icon: string | null;
}

const toCategory = (row: CategoryRow): Category => ({
  id: row.id,
  name: row.name,
  nameTemplate: row.nameTemplate ?? undefined,
  color: row.color,
  isDefault: row.isDefault === 1,
  isUncategorized: row.isUncategorized === 1,
  isArchived: row.isArchived === 1,
  createdByUserId: row.createdByUserId ?? undefined,
  spaceId: row.spaceId,
  icon: row.icon ?? undefined,
});

export function isUncategorizedCategory(
  category: Pick<Category, 'isUncategorized'>,
): boolean {
  return category.isUncategorized;
}

/** Keep the expense's saved label and color while the assigned category exists in its group. */
export async function resolveExpenseCategory(
  tx: SqlExecutor,
  groupId: string,
  assigned: Pick<Category, 'id' | 'name' | 'color'>,
) {
  const [known] = await tx.all(
    'SELECT 1 FROM categories WHERE id = ? AND spaceId = ?',
    [assigned.id, groupId],
  );
  if (known) return assigned;
  return groupUncategorized(tx, groupId);
}

export async function groupUncategorized(tx: SqlExecutor, groupId: string) {
  const [uncategorized] = await tx.all<Pick<Category, 'id' | 'name' | 'color'>>(
    'SELECT id, name, color FROM categories WHERE spaceId = ? AND isUncategorized = 1',
    [groupId],
  );
  return uncategorized;
}

export async function ensureDefaultCategories(
  transaction: SqlExecutor,
  spaceId: string,
): Promise<void> {
  const existing = await transaction.all<{ present: number }>(
    'SELECT 1 AS present FROM categories WHERE spaceId = ? LIMIT 1',
    [spaceId],
  );
  if (existing.length > 0) return;

  const [row] = await transaction.all<{ position: number }>(
    'SELECT COALESCE(MAX(position), 0) AS position FROM categories',
  );

  const ids = new Set<string>();
  while (ids.size < DEFAULT_CATEGORIES.length) {
    ids.add(await createUuid(transaction));
  }
  const uniqueIds = [...ids];

  for (const [index, category] of DEFAULT_CATEGORIES.entries()) {
    await transaction.run(
      'INSERT INTO categories (id, name, color, isDefault, position, spaceId, isUncategorized, nameTemplate) VALUES (?, ?, ?, 1, ?, ?, ?, ?)',
      [
        uniqueIds[index],
        category.name,
        category.color,
        row.position + index + 1,
        spaceId,
        Number(category.name === UNCATEGORIZED_NAME),
        isCategoryTemplate(category.name) ? category.name : null,
      ],
    );
  }
}

export async function listCategories(
  database: SqlExecutor,
  spaceId?: string,
): Promise<Category[]> {
  const rows = await database.all<CategoryRow>(
    `SELECT * FROM categories${spaceId === undefined ? '' : ' WHERE spaceId = ?'} ORDER BY position ASC`,
    spaceId === undefined ? [] : [spaceId],
  );
  return rows.map(toCategory);
}

/** The category `id` as it is stored now. */
async function storedCategory(transaction: SqlExecutor, id: string) {
  const [row] = await transaction.all<CategoryRow>(
    'SELECT * FROM categories WHERE id = ?',
    [id],
  );
  return toCategory(row);
}

/** The stamp a unit of a stored record has. */
type Stamped = { stamp?: SyncStamp } | null | undefined;

/**
 * The stamps of the name, color and icon units in a category's stored record. The record is
 * read as the import judges it and as the rest of the phone reads one, with `JSON.parse`:
 * where a key is written twice, that takes the last one and SQLite's JSON functions the
 * first. A record that is no JSON, or no record of the app's, which only an import can
 * bring, has no stamp to read.
 */
function unitStampsIn(record: string | null) {
  if (record === null) return {};
  try {
    const { units } = JSON.parse(record) as {
      units: { name: Stamped; color: Stamped; icon: Stamped };
    };
    return {
      nameStamp: units.name?.stamp,
      colorStamp: units.color?.stamp,
      iconStamp: units.icon?.stamp,
    };
  } catch {
    return {};
  }
}

/**
 * What an Edit Category that opens now on the category `listed` opens with: its name, its
 * color and its chosen icon, and the stamps of those units of its record where its space is
 * a shared ledger, all as they are stored at this moment (SYNC-476.2, SYNC-472.3). A list of
 * categories is no source for the stamps: an applied event can change a category's record
 * and leave its row as it is, and then no screen reads again. A category that is not stored
 * has the name and the color listed, no icon and no stamp.
 */
export async function readOpened(
  database: SqlExecutor,
  listed: Pick<Category, 'id' | 'name' | 'color' | 'nameTemplate'>,
): Promise<OpenedCategory> {
  const [row] = await database.all<{
    name: string;
    color: string;
    icon: string | null;
    record: string | null;
    nameTemplate: CategoryTemplate | null;
  }>(
    `SELECT COALESCE(c.name, opened.name) AS name, COALESCE(c.color, opened.color) AS color,
       c.icon, r.record, CASE WHEN c.id IS NULL THEN ? ELSE c.nameTemplate END AS nameTemplate
     FROM (SELECT ? AS id, ? AS name, ? AS color) opened
     LEFT JOIN categories c ON c.id = opened.id
     LEFT JOIN sync_records r ON r.groupId = c.spaceId AND r.type = 'category' AND r.id = c.id`,
    [listed.nameTemplate ?? null, listed.id, listed.name, listed.color],
  );
  return {
    name: row.name,
    nameTemplate: row.nameTemplate ?? undefined,
    color: row.color,
    icon: row.icon ?? undefined,
    ...unitStampsIn(row.record),
  };
}

/**
 * Saves the icon a category form selects, null for Automatic, unless it is the one the form
 * opened with: the chosen icon then stays as it is at that moment, an icon the app does not
 * offer and one another phone gave meanwhile included (CATEGORIES-68.2). In a shared ledger
 * the choice is written as an event that holds the icon alone, after any other event of the
 * same save, on top of the stamp the icon unit had when the form opened, or on none
 * (SYNC-472.3).
 */
async function saveChosenIcon(
  transaction: SqlExecutor,
  group: SharedGroup | undefined,
  id: string,
  selected: string | null,
  opened: OpenedIcon,
) {
  const before = opened.icon ?? null;
  if (selected === before) return;
  await transaction.run('UPDATE categories SET icon = ? WHERE id = ?', [
    selected,
    id,
  ]);
  if (group)
    await writeLocalChange(
      transaction,
      group,
      'category',
      id,
      { icon: selected },
      { icon: { value: before, stamp: opened.iconStamp } },
    );
}

/**
 * Adds a category to a space, with `icon` as its chosen icon when one is given
 * (CATEGORIES-68.2). Rejects with ReadOnlyCopyError, having stored nothing, when the space is
 * a group that is a read-only copy at that moment (SYNC-460.1), as every change of a category
 * below does.
 */
export async function createCategory(
  database: Database,
  input: {
    name: string;
    color: string;
    createdByUserId: string;
    spaceId: string;
    icon?: string | null;
  },
): Promise<Category> {
  return database.transaction(async (transaction) => {
    const group = await sharedGroupToChange(transaction, input.spaceId);
    const id = await createUuid(transaction);
    const [row] = await transaction.all<{ nextPosition: number }>(
      'SELECT COALESCE(MAX(position), 0) + 1 AS nextPosition FROM categories',
    );
    await transaction.run(
      'INSERT INTO categories (id, name, color, isDefault, position, createdByUserId, spaceId) VALUES (?, ?, ?, 0, ?, ?, ?)',
      [
        id,
        input.name,
        input.color,
        row.nextPosition,
        input.createdByUserId,
        input.spaceId,
      ],
    );
    if (group)
      await writeLocalChange(transaction, group, 'category', id, {
        name: input.name,
        color: input.color,
        archived: false,
      });
    // The first event holds no icon: a chosen one follows in its own (SYNC-38.4).
    await saveChosenIcon(transaction, group, id, input.icon ?? null, {});
    return storedCategory(transaction, id);
  });
}

type SharedCategory = SharedGroup &
  Pick<CategoryRow, 'isDefault' | 'createdByUserId'>;

/** The space a category is stored in, or '' when it is not stored. */
async function storedSpaceOf(transaction: SqlExecutor, id: string) {
  const [{ spaceId }] = await transaction.all<{ spaceId: string }>(
    `SELECT COALESCE((SELECT spaceId FROM categories WHERE id = ?), '') AS spaceId`,
    [id],
  );
  return spaceId;
}

/**
 * The shared ledger the category is in, with what a deletion keeps of the category. Throws
 * ReadOnlyCopyError when its group is a read-only copy at that moment (SYNC-460.1).
 *
 * `spaceId` is the space the screen changes the category in, and the one checked when given:
 * a change refused because the group became a read-only copy says so even when the sync that
 * made it one also deleted the category, whose row then no longer names the group.
 */
async function sharedGroupForCategory(
  transaction: SqlExecutor,
  id: string,
  spaceId: string | undefined,
): Promise<SharedCategory | undefined> {
  const group = await sharedGroupToChange(
    transaction,
    spaceId ?? (await storedSpaceOf(transaction, id)),
  );
  if (!group) return undefined;
  const [kept] = await transaction.all<
    Pick<CategoryRow, 'isDefault' | 'createdByUserId'>
  >('SELECT isDefault, createdByUserId FROM categories WHERE id = ?', [id]);
  return { ...group, ...kept };
}

/**
 * Archives or restores a category. `spaceId`, the space the screen shows it in, is the one
 * checked for a read-only copy (SYNC-460.1), as in each change of a category below.
 */
export function setCategoryArchived(
  database: Database,
  id: string,
  archived: boolean,
  spaceId?: string,
): Promise<void> {
  return database.transaction(async (transaction) => {
    const group = await sharedGroupForCategory(transaction, id, spaceId);
    await writeCategoryArchived(transaction, id, archived, group);
  });
}

async function writeCategoryArchived(
  transaction: SqlExecutor,
  id: string,
  archived: boolean,
  group: SharedGroup | undefined,
) {
  const result = await transaction.run(
    'UPDATE categories SET isArchived = ? WHERE id = ? AND isUncategorized = 0',
    [archived ? 1 : 0, id],
  );
  if (result.changes !== 1)
    throw new Error('Category cannot be archived or restored');
  if (group)
    await writeLocalChange(transaction, group, 'category', id, { archived });
}

export async function deleteCategory(
  database: Database,
  id: string,
  spaceId?: string,
): Promise<void> {
  await database.transaction(async (transaction) => {
    const group = await sharedGroupForCategory(transaction, id, spaceId);
    // The expense foreign key also prevents deleting a category that became used
    // after the confirmation opened.
    const result = await transaction.run(
      'DELETE FROM categories WHERE id = ? AND isUncategorized = 0',
      [id],
    );
    if (result.changes !== 1) throw new Error('Category cannot be deleted');
    if (group) {
      await writeLocalDeletion(transaction, group, 'category', id);
      // These local attributes have no sync unit. Keep them if this deletion is undone.
      await transaction.run(
        `UPDATE sync_received SET categoryDefault = ?, categoryCreator = ?
         WHERE groupId = ? AND type = 'category' AND id = ?`,
        [group.isDefault, group.createdByUserId, group.groupId, id],
      );
    }
  });
}

/**
 * Moves the expenses of `sourceId` to `targetId` and archives `sourceId`, both in `spaceId`.
 * The space's group is checked for a read-only copy before either category is read, since the
 * sync that made it one may also have archived or deleted them (SYNC-460.1).
 */
export async function moveAndArchiveCategory(
  database: Database,
  sourceId: string,
  targetId: string,
  spaceId: string,
): Promise<void> {
  await database.transaction(async (transaction) => {
    const group = await sharedGroupToChange(transaction, spaceId);
    const [source] = await transaction.all<CategoryRow>(
      'SELECT * FROM categories WHERE id = ?',
      [sourceId],
    );
    const [target] = await transaction.all<CategoryRow>(
      'SELECT * FROM categories WHERE id = ?',
      [targetId],
    );
    if (
      !source ||
      !target ||
      sourceId === targetId ||
      source.isArchived ||
      target.isArchived ||
      source.spaceId !== spaceId ||
      target.spaceId !== spaceId
    )
      throw new Error('Categories cannot be moved');
    await moveExpensesToCategory(transaction, sourceId, target, group);
    await writeCategoryArchived(transaction, sourceId, true, group);
  });
}

export function categoryNameUnit({
  name,
  nameTemplate,
}: Pick<Category, 'name' | 'nameTemplate'>) {
  return nameTemplate ? { template: nameTemplate } : name;
}

/** The name and color units an Edit Category opened with, for an event to be compared with and based on. */
const openedUnits = (opened: OpenedUnits): UnitBaseline => ({
  name: { value: categoryNameUnit(opened), stamp: opened.nameStamp },
  color: { value: opened.color, stamp: opened.colorStamp },
});

/**
 * Saves a category's name and color, and resolves with the category as it is stored then.
 * A category form also gives `opened`, what it opened with of the name and the color. In a
 * shared ledger the save then writes only the one the user changed from that, the name
 * compared trimmed and the color whatever its case, on top of the stamp its unit had when
 * the form opened, or on none; the other stays as it is stored at that moment, with what
 * another phone gave it meanwhile (SYNC-476.2, CATEGORIES-11.4). Without `opened` the event
 * holds what differs from the record as it is stored. A category that is not stored, or is
 * Uncategorized, rejects whatever the save would write.
 *
 * A category form gives `icon` too: the icon it selects, null for Automatic, and what it
 * opened with of the icon, which decides whether the icon is saved (CATEGORIES-68.2).
 * Without `icon` the chosen icon stays as it is.
 */
export async function updateCategory(
  database: Database,
  input: {
    id: string;
    name: string;
    color: string;
    spaceId?: string;
    opened?: OpenedUnits;
    /** The form compares against its opening display text, which can differ from name. */
    nameChanged?: boolean;
    icon?: { selected: string | null; opened: OpenedIcon };
  },
): Promise<Category> {
  return database.transaction(async (transaction) => {
    const { id, name, color, spaceId, opened, icon } = input;
    const group = await sharedGroupForCategory(transaction, id, spaceId);
    const values: Partial<Pick<Category, 'name' | 'color'>> = { name, color };
    // The form compares the displayed name in every ledger. A direct save
    // compares stored names only with a shared ledger's opening baseline.
    const directSaveWritesName =
      !group || !opened || name.trim() !== opened.name.trim();
    if (!(input.nameChanged ?? directSaveWritesName)) delete values.name;
    if (group && opened) {
      if (color.toUpperCase() === opened.color.toUpperCase())
        delete values.color;
    }
    const result = await transaction.run(
      'UPDATE categories SET nameTemplate = CASE WHEN ? IS NULL THEN nameTemplate ELSE NULL END, name = COALESCE(?, name), color = COALESCE(?, color) WHERE id = ? AND isUncategorized = 0',
      [values.name ?? null, values.name ?? null, values.color ?? null, id],
    );
    if (result.changes === 0) throw new Error('Category cannot be updated');
    if (group)
      await writeLocalChange(
        transaction,
        group,
        'category',
        id,
        values,
        opened && openedUnits(opened),
      );
    if (icon)
      await saveChosenIcon(transaction, group, id, icon.selected, icon.opened);
    return storedCategory(transaction, id);
  });
}
