import type { SyncRefusal } from '@shared-expense/domain';
import type { Database, SqlExecutor } from '../storage';
import { notifyApplied } from './apply';
import { storedJson } from './stored-json';

/** A change this phone uploaded that was refused and has not been dismissed. */
export interface UnappliedChange {
  groupId: string;
  id: string;
  reason: SyncRefusal;
  content: unknown;
}

type ChangeRow = Omit<UnappliedChange, 'content'> & { content: string };

const notices =
  'FROM sync_refusals r JOIN sync_unapplied u ON u.refusal = r.position AND u.dismissed = 0';

function unpack<T extends ChangeRow>({ content, ...row }: T) {
  return { ...row, content: JSON.parse(content) as unknown };
}

export async function listUnappliedChanges(
  database: SqlExecutor,
): Promise<UnappliedChange[]> {
  const rows = await database.all<ChangeRow>(
    `SELECT r.groupId, r.id, r.reason, r.content ${notices} ORDER BY r.position`,
  );
  return rows.map(unpack);
}

export async function countGroupUnapplied(
  database: SqlExecutor,
  groupId: string,
) {
  const [{ count }] = await database.all<{ count: number }>(
    `SELECT COUNT(*) AS count ${notices} WHERE r.groupId = ?`,
    [groupId],
  );
  return count;
}

/** The name a record of each type has now in its group (?1), by its ID (?2). */
const CURRENT_NAME = new Map<unknown, string>([
  [
    'expense',
    'SELECT title AS name FROM expenses WHERE spaceId = ?1 AND id = ?2',
  ],
  ['member', 'SELECT name FROM group_members WHERE groupId = ?1 AND id = ?2'],
  [
    'category',
    'SELECT name, nameTemplate, isUncategorized FROM categories WHERE spaceId = ?1 AND id = ?2',
  ],
  [
    'repayment',
    `SELECT json_object('payer', payer, 'receiver', receiver) AS name
     FROM repayments WHERE spaceId = ?1 AND id = ?2`,
  ],
]);

/**
 * Resolve names against the ledger as it is now, including trash and former members. A
 * repayment's `currentName` is who paid and who received as it is stored now, as JSON
 * (LEDGER-387.1). Which record a refused event is of is read as the phone sent it
 * (storedJson), never by a statement: one that writes a key twice names the last value.
 */
export async function listGroupUnapplied(
  database: SqlExecutor,
  groupId: string,
) {
  const rows = await database.all<ChangeRow>(
    `SELECT r.groupId, r.id, r.reason, r.content ${notices}
     WHERE r.groupId = ? ORDER BY r.position`,
    [groupId],
  );
  type Current = {
    name: string;
    nameTemplate?: import('@shared-expense/domain').CategoryTemplate | null;
    isUncategorized?: number;
  };
  const named: (ChangeRow & {
    currentName: string | null;
    currentCategory?: Pick<Current, 'name' | 'nameTemplate'> & {
      isUncategorized: boolean;
    };
  })[] = [];
  for (const row of rows) {
    const query = CURRENT_NAME.get(storedJson(row.content, 'type'));
    const id = storedJson(row.content, 'id');
    const [current] =
      query && typeof id === 'string'
        ? await database.all<Current>(query, [groupId, id])
        : [];
    named.push({
      ...row,
      currentName: current?.name ?? null,
      ...(current?.isUncategorized !== undefined && {
        currentCategory: {
          ...current,
          isUncategorized: !!current.isUncategorized,
        },
      }),
    });
  }
  return named.map(unpack);
}

export async function dismissUnapplied(
  database: Database,
  groupId: string,
  id: string,
) {
  const { changes } = await database.run(
    `UPDATE sync_unapplied SET dismissed = 1 WHERE dismissed = 0
     AND refusal = (SELECT position FROM sync_refusals WHERE groupId = ? AND id = ?)`,
    [groupId, id],
  );
  if (changes) notifyApplied(database, groupId);
}
