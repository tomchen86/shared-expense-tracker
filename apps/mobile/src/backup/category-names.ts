import { isCategoryTemplate, isSyncUnitValue } from '@shared-expense/domain';
import type { SqlExecutor } from '../storage';

// The projection stores the stable spelling even for templates. A literal
// with the same spelling has no template identifier (BACKUP-81.1).
export async function readCategoryIdentities(file: SqlExecutor) {
  const categories = await file.all<{
    id: string;
    spaceId: string;
    name: string;
    nameTemplate: string | null;
    isUncategorized: number;
  }>('SELECT id, spaceId, name, nameTemplate, isUncategorized FROM categories');
  const reserved = new Map<string, string>();
  for (const {
    id,
    spaceId,
    name,
    nameTemplate,
    isUncategorized,
  } of categories) {
    if (isUncategorized) {
      if (nameTemplate !== null || name !== 'Uncategorized') return undefined;
      reserved.set(spaceId, id);
    }
    if (
      nameTemplate !== null &&
      (name !== nameTemplate || !isCategoryTemplate(nameTemplate))
    )
      return undefined;
  }
  return reserved;
}

// Check each version independently. A pending edit or deletion can hide a
// received name entirely, and a partial record need not have a name at all.
// Judge both the row's kind and ID and the ones written inside its JSON.
export function validCategoryName(
  content: unknown,
  reserved: string | undefined,
  type?: string,
  id?: string,
) {
  const record = content as
    | {
        type?: unknown;
        id?: unknown;
        units?: { name?: { value?: unknown } | null };
      }
    | null
    | undefined;
  if (type !== 'category' && record?.type !== 'category') return true;
  const name = record?.units?.name;
  if (name === undefined) return true;
  if (!isSyncUnitValue('category', 'name', name?.value)) return false;
  if (reserved !== undefined && (id === reserved || record?.id === reserved))
    return name?.value === 'Uncategorized';
  return true;
}
