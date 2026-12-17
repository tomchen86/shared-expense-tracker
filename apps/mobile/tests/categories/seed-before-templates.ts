import { DEFAULT_CATEGORIES } from '@shared-expense/domain';
import { createUuid, type SqlExecutor } from '../../src/storage';

// These migration tests start with an empty database from before categories
// had a nameTemplate column. Only the current schema can use today's seeder.
export async function seedCategoriesBeforeTemplates(
  tx: SqlExecutor,
  spaceId: string,
) {
  for (const [index, { name, color }] of DEFAULT_CATEGORIES.entries()) {
    await tx.run(
      'INSERT INTO categories (id, name, color, isDefault, position, spaceId, isUncategorized) VALUES (?, ?, ?, 1, ?, ?, ?)',
      [
        await createUuid(tx),
        name,
        color,
        index + 1,
        spaceId,
        Number(name === 'Uncategorized'),
      ],
    );
  }
}
